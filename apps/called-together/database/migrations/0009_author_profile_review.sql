-- Author profile review (#26). A writer submits one exact saved revision; an
-- Approver requests changes or approves it. Approval is publication: it selects
-- the public revision in the same transaction. Submissions and review decisions
-- are append-only, like profile revisions.
CREATE TABLE dbo.AuthorProfileSubmissions (
 Id uniqueidentifier NOT NULL CONSTRAINT PK_AuthorProfileSubmissions PRIMARY KEY,
 AuthorId uniqueidentifier NOT NULL,
 RevisionId uniqueidentifier NOT NULL,
 SubmittedByActorId uniqueidentifier NOT NULL,
 SubmittedByName nvarchar(200) NOT NULL,
 SubmittedAt datetime2(3) NOT NULL CONSTRAINT DF_AuthorProfileSubmissions_Time DEFAULT SYSUTCDATETIME(),
 -- A revision is submitted at most once; resubmission requires a new saved revision.
 CONSTRAINT UQ_AuthorProfileSubmissions_Revision UNIQUE(RevisionId),
 CONSTRAINT UQ_AuthorProfileSubmissions_Author UNIQUE(AuthorId,Id),
 CONSTRAINT FK_AuthorProfileSubmissions_Revision FOREIGN KEY(AuthorId,RevisionId) REFERENCES dbo.AuthorProfileRevisions(AuthorId,Id),
 CONSTRAINT FK_AuthorProfileSubmissions_Actor FOREIGN KEY(SubmittedByActorId) REFERENCES dbo.EditorialActors(Id)
);
CREATE TABLE dbo.AuthorProfileReviewDecisions (
 Id uniqueidentifier NOT NULL CONSTRAINT PK_AuthorProfileReviewDecisions PRIMARY KEY,
 SubmissionId uniqueidentifier NOT NULL,
 Decision varchar(20) NOT NULL CONSTRAINT CK_AuthorProfileReviewDecisions_Decision CHECK (Decision IN ('approved','changes_requested')),
 Feedback nvarchar(4000) NULL,
 ReviewerActorId uniqueidentifier NOT NULL,
 ReviewerName nvarchar(200) NOT NULL,
 -- The reviewer owned the profile or created the revision (Administrator+Writer+Approver only).
 SelfReview bit NOT NULL,
 DecidedAt datetime2(3) NOT NULL CONSTRAINT DF_AuthorProfileReviewDecisions_Time DEFAULT SYSUTCDATETIME(),
 CONSTRAINT UQ_AuthorProfileReviewDecisions_Submission UNIQUE(SubmissionId),
 CONSTRAINT CK_AuthorProfileReviewDecisions_Feedback CHECK (Decision='approved' OR (Feedback IS NOT NULL AND LEN(LTRIM(RTRIM(Feedback)))>0)),
 CONSTRAINT FK_AuthorProfileReviewDecisions_Submission FOREIGN KEY(SubmissionId) REFERENCES dbo.AuthorProfileSubmissions(Id),
 CONSTRAINT FK_AuthorProfileReviewDecisions_Actor FOREIGN KEY(ReviewerActorId) REFERENCES dbo.EditorialActors(Id)
);
EXEC sys.sp_executesql N'CREATE TRIGGER dbo.AuthorProfileSubmissions_Immutable ON dbo.AuthorProfileSubmissions INSTEAD OF UPDATE,DELETE AS BEGIN THROW 53320,''Profile history is immutable.'',1; END';
EXEC sys.sp_executesql N'CREATE TRIGGER dbo.AuthorProfileReviewDecisions_Immutable ON dbo.AuthorProfileReviewDecisions INSTEAD OF UPDATE,DELETE AS BEGIN THROW 53320,''Profile history is immutable.'',1; END';

-- At most one submission awaits review per author; NULL means none.
ALTER TABLE dbo.Authors ADD OpenProfileSubmissionId uniqueidentifier NULL;
ALTER TABLE dbo.Authors ADD CONSTRAINT FK_Authors_OpenProfileSubmission FOREIGN KEY(Id,OpenProfileSubmissionId) REFERENCES dbo.AuthorProfileSubmissions(AuthorId,Id);

-- Profile events identify the author and the exact profile revision.
ALTER TABLE dbo.ActivityEvents ADD AuthorId uniqueidentifier NULL, ProfileRevisionId uniqueidentifier NULL;
ALTER TABLE dbo.ActivityEvents ADD CONSTRAINT FK_ActivityEvents_ProfileRevision FOREIGN KEY(AuthorId,ProfileRevisionId) REFERENCES dbo.AuthorProfileRevisions(AuthorId,Id);
ALTER TABLE dbo.ActivityEvents DROP CONSTRAINT CK_ActivityEvents_Type, CK_ActivityEvents_Target, CK_ActivityEvents_Reason;
-- Nested batch: the checks reference columns added above.
EXEC sys.sp_executesql N'ALTER TABLE dbo.ActivityEvents ADD
 CONSTRAINT CK_ActivityEvents_Reason CHECK (Reason IN (''completed'',''cutover'',''legacy'',''self_approval'')),
 CONSTRAINT CK_ActivityEvents_Type CHECK (EventType IN (
  ''account_created'',''account_bootstrapped'',''setup_completed'',''role_granted'',''role_revoked'',
  ''account_enabled'',''account_disabled'',''login'',''logout'',''sessions_revoked'',''password_reset'',''auth_cutover'',''invitation_renewed'',
  ''article_created'',''article_edited'',''article_archived'',''article_submitted'',''changes_requested'',
  ''article_approved'',''article_published'',''article_unpublished'',
  ''profile_saved'',''profile_submitted'',''profile_changes_requested'',''profile_approved'')),
 CONSTRAINT CK_ActivityEvents_Target CHECK (
  (EventType IN (''article_created'',''article_edited'',''article_archived'',''article_submitted'',''changes_requested'',''article_approved'',''article_published'',''article_unpublished'')
   AND ArticleId IS NOT NULL AND RevisionId IS NOT NULL AND AuthorId IS NULL AND ProfileRevisionId IS NULL)
  OR (EventType IN (''profile_saved'',''profile_submitted'',''profile_changes_requested'',''profile_approved'')
   AND AuthorId IS NOT NULL AND ProfileRevisionId IS NOT NULL AND ArticleId IS NULL AND RevisionId IS NULL)
  OR (EventType NOT IN (''article_created'',''article_edited'',''article_archived'',''article_submitted'',''changes_requested'',''article_approved'',''article_published'',''article_unpublished'',
   ''profile_saved'',''profile_submitted'',''profile_changes_requested'',''profile_approved'')
   AND AuthorId IS NULL AND ProfileRevisionId IS NULL AND (EventType=''auth_cutover'' OR TargetAccountId IS NOT NULL))),
 CONSTRAINT CK_ActivityEvents_SelfApproval CHECK (Reason<>''self_approval'' OR EventType=''profile_approved'')';

EXEC sys.sp_executesql N'CREATE OR ALTER PROCEDURE dbo.AuthorProfileOperation
 @SessionId nvarchar(36), @Action varchar(20), @ProfileId uniqueidentifier=NULL, @ExpectedRevisionId uniqueidentifier=NULL,
 @DisplayName nvarchar(200)=NULL,@Biography nvarchar(max)=NULL,@PhotoUrl nvarchar(2048)=NULL,@PhotoAlt nvarchar(500)=NULL,@Affiliation nvarchar(300)=NULL,
 @SubmissionId uniqueidentifier=NULL,@Feedback nvarchar(max)=NULL
AS
BEGIN
 SET NOCOUNT ON; SET XACT_ABORT ON;
 BEGIN TRANSACTION;
 BEGIN TRY
  DECLARE @lock int,@actor uniqueidentifier,@user nvarchar(36),@name nvarchar(200),@writer bit=0,@approver bit=0,@admin bit=0,
   @latest uniqueidentifier,@approved uniqueidentifier,@open uniqueidentifier,@owner uniqueidentifier,@revision uniqueidentifier=NEWID(),@number int,
   @submittedRevision uniqueidentifier,@creator uniqueidentifier,@self bit=0,@decision uniqueidentifier=NEWID();
  -- Same lock as account role changes, disablement and session revocation.
  EXEC @lock=sys.sp_getapplock @Resource=N''CalledTogether:accounts:administration'',@LockMode=''Exclusive'',@LockOwner=''Transaction'',@LockTimeout=5000;
  IF @lock<0 THROW 53309,''Profiles are busy. Try again.'',1;
  SELECT @actor=u.actorId,@user=u.id,@name=u.name FROM dbo.AuthSessions s JOIN dbo.AuthUsers u ON u.id=s.userId
   WHERE s.id=@SessionId AND s.expiresAt>SYSUTCDATETIME() AND u.disabled=0 AND u.activatedAt IS NOT NULL AND u.emailVerified=1
    AND EXISTS(SELECT 1 FROM dbo.AuthInvitations i WHERE i.UserId=u.id AND i.AcceptedAt IS NOT NULL);
  IF @actor IS NULL THROW 53303,''Editorial access required.'',1;
  IF EXISTS(SELECT 1 FROM dbo.AuthRoleAssignments WHERE UserId=@user AND Role=''Writer'') SET @writer=1;
  IF EXISTS(SELECT 1 FROM dbo.AuthRoleAssignments WHERE UserId=@user AND Role=''Approver'') SET @approver=1;
  IF EXISTS(SELECT 1 FROM dbo.AuthRoleAssignments WHERE UserId=@user AND Role=''Administrator'') SET @admin=1;
  IF @Action IS NULL OR @Action NOT IN (''read'',''save'',''list'',''submit'',''review_list'',''review_read'',''request_changes'',''approve'')
   THROW 53300,''Invalid profile operation.'',1;
  IF @Action IN (''read'',''save'',''list'',''submit'') AND @writer=0 THROW 53303,''Writer access required.'',1;
  IF @Action IN (''review_list'',''review_read'',''request_changes'',''approve'') AND @approver=0 THROW 53303,''Approver access required.'',1;
  IF @Action=''list''
  BEGIN
   SELECT p.Id AS id,COALESCE(v.DisplayName,p.DisplayName) AS displayName FROM dbo.Authors p
    LEFT JOIN dbo.AuthorProfileRevisions v ON v.Id=p.LatestProfileRevisionId
    WHERE p.ActorId=@actor OR @admin=1 ORDER BY displayName,p.Id;
   COMMIT; RETURN;
  END;
  IF @Action=''review_list''
  BEGIN
   SELECT p.Id AS id,v.DisplayName AS displayName,s.Id AS submissionId,s.RevisionId AS revisionId,v.RevisionNumber AS revisionNumber,
    s.SubmittedByName AS submittedBy,s.SubmittedAt AS submittedAt,CASE WHEN p.ApprovedProfileRevisionId IS NULL THEN 0 ELSE 1 END AS hasApprovedRevision
    FROM dbo.Authors p JOIN dbo.AuthorProfileSubmissions s ON s.AuthorId=p.Id AND s.Id=p.OpenProfileSubmissionId
    JOIN dbo.AuthorProfileRevisions v ON v.AuthorId=s.AuthorId AND v.Id=s.RevisionId
    ORDER BY s.SubmittedAt,s.Id;
   COMMIT; RETURN;
  END;
  IF @Action IN (''review_read'',''request_changes'',''approve'')
  BEGIN
   IF @ProfileId IS NULL OR NOT EXISTS(SELECT 1 FROM dbo.Authors WHERE Id=@ProfileId) THROW 53303,''Profile access denied.'',1;
  END
  ELSE
  BEGIN
   IF @ProfileId IS NULL
    SELECT TOP(1) @ProfileId=Id FROM dbo.Authors WHERE ActorId=@actor ORDER BY CreatedAt,Id;
   IF @ProfileId IS NOT NULL AND NOT EXISTS(SELECT 1 FROM dbo.Authors WHERE Id=@ProfileId AND (ActorId=@actor OR @admin=1))
    THROW 53303,''Profile access denied.'',1;
  END;
  SELECT @latest=LatestProfileRevisionId,@approved=ApprovedProfileRevisionId,@open=OpenProfileSubmissionId,@owner=ActorId
   FROM dbo.Authors WHERE Id=@ProfileId;
  IF @Action=''save''
  BEGIN
   IF (@latest<>@ExpectedRevisionId OR (@latest IS NULL AND @ExpectedRevisionId IS NOT NULL) OR (@latest IS NOT NULL AND @ExpectedRevisionId IS NULL))
    THROW 53309,''Profile changed. Reload before saving.'',1;
   IF @DisplayName IS NULL OR LEN(LTRIM(RTRIM(@DisplayName)))=0 OR DATALENGTH(@Biography)>8000
    OR (@PhotoUrl IS NULL AND @PhotoAlt IS NOT NULL) OR (@PhotoUrl IS NOT NULL AND (@PhotoUrl NOT LIKE N''https://%'' OR @PhotoAlt IS NULL))
    THROW 53300,''Invalid profile content.'',1;
   IF @ProfileId IS NULL
   BEGIN
    SET @ProfileId=NEWID();
    INSERT dbo.Authors(Id,Slug,DisplayName,ActorId) VALUES(@ProfileId,LOWER(CONVERT(varchar(36),@ProfileId)),@DisplayName,@actor);
   END;
   SELECT @number=ISNULL(MAX(RevisionNumber),0)+1 FROM dbo.AuthorProfileRevisions WHERE AuthorId=@ProfileId;
   INSERT dbo.AuthorProfileRevisions(Id,AuthorId,RevisionNumber,DisplayName,Biography,PhotoUrl,PhotoAlt,Affiliation,SavedByActorId,SavedByName,Source)
    VALUES(@revision,@ProfileId,@number,@DisplayName,@Biography,@PhotoUrl,@PhotoAlt,@Affiliation,@actor,@name,''save'');
   UPDATE dbo.Authors SET LatestProfileRevisionId=@revision,UpdatedAt=SYSUTCDATETIME() WHERE Id=@ProfileId;
   INSERT dbo.ActivityEvents(Id,EventType,Outcome,ActorKind,ActingAccountId,AuthorId,ProfileRevisionId,Reason,CorrelationId)
    VALUES(NEWID(),''profile_saved'',''success'',''account'',@user,@ProfileId,@revision,''completed'',NEWID());
   SELECT @revision AS id;
  END
  ELSE IF @Action=''submit''
  BEGIN
   -- The writer submits exactly the revision they last saw; anything newer must be reloaded first.
   IF @latest IS NULL OR @ExpectedRevisionId IS NULL OR @latest<>@ExpectedRevisionId
    THROW 53309,''Profile changed. Reload before submitting.'',1;
   IF @open IS NOT NULL THROW 53309,''This profile is already awaiting review.'',1;
   IF @latest=@approved THROW 53309,''This revision is already public.'',1;
   IF EXISTS(SELECT 1 FROM dbo.AuthorProfileSubmissions WHERE RevisionId=@latest)
    THROW 53309,''Save a new revision before resubmitting.'',1;
   SET @SubmissionId=NEWID();
   INSERT dbo.AuthorProfileSubmissions(Id,AuthorId,RevisionId,SubmittedByActorId,SubmittedByName)
    VALUES(@SubmissionId,@ProfileId,@latest,@actor,@name);
   UPDATE dbo.Authors SET OpenProfileSubmissionId=@SubmissionId,UpdatedAt=SYSUTCDATETIME() WHERE Id=@ProfileId;
   INSERT dbo.ActivityEvents(Id,EventType,Outcome,ActorKind,ActingAccountId,AuthorId,ProfileRevisionId,Reason,CorrelationId)
    VALUES(NEWID(),''profile_submitted'',''success'',''account'',@user,@ProfileId,@latest,''completed'',@SubmissionId);
   SELECT @SubmissionId AS id;
  END
  ELSE IF @Action IN (''request_changes'',''approve'')
  BEGIN
   -- Only the open submission, for the exact snapshot the reviewer inspected, can be decided.
   SELECT @submittedRevision=s.RevisionId,@creator=v.SavedByActorId,@number=v.RevisionNumber
    FROM dbo.AuthorProfileSubmissions s JOIN dbo.AuthorProfileRevisions v ON v.AuthorId=s.AuthorId AND v.Id=s.RevisionId
    WHERE s.Id=@SubmissionId AND s.AuthorId=@ProfileId;
   IF @submittedRevision IS NULL OR @open IS NULL OR @open<>@SubmissionId
    OR @ExpectedRevisionId IS NULL OR @ExpectedRevisionId<>@submittedRevision
    THROW 53309,''This submission is no longer awaiting review. Reload.'',1;
   IF @Feedback IS NOT NULL AND LEN(LTRIM(RTRIM(@Feedback)))=0 SET @Feedback=NULL;
   IF LEN(@Feedback)>4000 OR (@Action=''request_changes'' AND @Feedback IS NULL)
    THROW 53300,''Invalid review feedback.'',1;
   IF @owner=@actor OR @creator=@actor SET @self=1;
   IF @self=1 AND (@admin=0 OR @writer=0) THROW 53303,''An independent Approver must review this profile.'',1;
   IF @Action=''approve'' AND EXISTS(SELECT 1 FROM dbo.AuthorProfileRevisions WHERE AuthorId=@ProfileId AND Id=@approved AND RevisionNumber>=@number)
    THROW 53309,''A newer revision is already public.'',1;
   INSERT dbo.AuthorProfileReviewDecisions(Id,SubmissionId,Decision,Feedback,ReviewerActorId,ReviewerName,SelfReview)
    VALUES(@decision,@SubmissionId,CASE @Action WHEN ''approve'' THEN ''approved'' ELSE ''changes_requested'' END,@Feedback,@actor,@name,@self);
   UPDATE dbo.Authors SET OpenProfileSubmissionId=NULL,
    ApprovedProfileRevisionId=CASE WHEN @Action=''approve'' THEN @submittedRevision ELSE ApprovedProfileRevisionId END,
    UpdatedAt=SYSUTCDATETIME() WHERE Id=@ProfileId;
   INSERT dbo.ActivityEvents(Id,EventType,Outcome,ActorKind,ActingAccountId,AuthorId,ProfileRevisionId,Reason,CorrelationId)
    VALUES(NEWID(),CASE @Action WHEN ''approve'' THEN ''profile_approved'' ELSE ''profile_changes_requested'' END,''success'',''account'',@user,
     @ProfileId,@submittedRevision,CASE WHEN @Action=''approve'' AND @self=1 THEN ''self_approval'' ELSE ''completed'' END,@SubmissionId);
   SELECT @decision AS id;
  END
  ELSE
  BEGIN
   -- read and review_read: header, revisions (newest first), submissions with decisions.
   SELECT Id AS id,LatestProfileRevisionId AS latestRevisionId,ApprovedProfileRevisionId AS approvedRevisionId,
    OpenProfileSubmissionId AS openSubmissionId,ActorId AS ownerActorId FROM dbo.Authors WHERE Id=@ProfileId;
   SELECT Id AS id,RevisionNumber AS number,DisplayName AS displayName,COALESCE(Biography,N'''') AS biography,
    COALESCE(PhotoUrl,N'''') AS photoUrl,COALESCE(PhotoAlt,N'''') AS photoAlt,COALESCE(Affiliation,N'''') AS affiliation,
    SavedByActorId AS actorId,SavedByName AS savedBy,SavedAt AS savedAt
    FROM dbo.AuthorProfileRevisions WHERE AuthorId=@ProfileId ORDER BY RevisionNumber DESC;
   SELECT s.Id AS id,s.RevisionId AS revisionId,s.SubmittedByName AS submittedBy,s.SubmittedAt AS submittedAt,
    d.Decision AS decision,d.Feedback AS feedback,d.ReviewerName AS reviewedBy,d.DecidedAt AS decidedAt,d.SelfReview AS selfReview
    FROM dbo.AuthorProfileSubmissions s JOIN dbo.AuthorProfileRevisions v ON v.AuthorId=s.AuthorId AND v.Id=s.RevisionId
    LEFT JOIN dbo.AuthorProfileReviewDecisions d ON d.SubmissionId=s.Id
    WHERE s.AuthorId=@ProfileId ORDER BY v.RevisionNumber DESC;
  END;
  COMMIT;
 END TRY
 BEGIN CATCH
  IF @@TRANCOUNT>0 ROLLBACK;
  THROW;
 END CATCH
END';

-- Activity listing also returns the profile target of profile events.
EXEC sys.sp_executesql N'CREATE OR ALTER PROCEDURE dbo.AuthListActivity @SessionId nvarchar(36),@Page int=1,@AccountId nvarchar(36)=NULL,@EventType varchar(40)=NULL,@From datetime2(3)=NULL,@Until datetime2(3)=NULL
AS
BEGIN
 SET NOCOUNT ON;
 IF @Page IS NULL OR @Page<1 OR @Page>10000 THROW 53203,''Invalid page.'',1;
 IF NOT EXISTS(SELECT 1 FROM dbo.AuthSessions s JOIN dbo.AuthUsers u ON u.id=s.userId JOIN dbo.AuthRoleAssignments r ON r.UserId=u.id AND r.Role=''Administrator''
   WHERE s.id=@SessionId AND s.expiresAt>SYSUTCDATETIME() AND u.disabled=0 AND u.activatedAt IS NOT NULL AND u.emailVerified=1 AND EXISTS(SELECT 1 FROM dbo.AuthInvitations i WHERE i.UserId=u.id AND i.AcceptedAt IS NOT NULL)) THROW 53204,''Administrator required.'',1;
 WITH events AS (
 SELECT Id,OccurredAt,EventType COLLATE Latin1_General_100_BIN2 AS EventType,Outcome COLLATE Latin1_General_100_BIN2 AS Outcome,ActorKind COLLATE Latin1_General_100_BIN2 AS ActorKind,ActingAccountId COLLATE Latin1_General_100_BIN2 AS ActingAccountId,TargetAccountId COLLATE Latin1_General_100_BIN2 AS TargetAccountId,ArticleId,RevisionId,AuthorId,ProfileRevisionId,Role COLLATE Latin1_General_100_BIN2 AS Role,Reason COLLATE Latin1_General_100_BIN2 AS Reason,CorrelationId,1 AS Attempts FROM dbo.ActivityEvents
 UNION ALL
 SELECT Id,PeriodStart,EventType COLLATE Latin1_General_100_BIN2,CASE WHEN EventType=''code_requested'' THEN ''success'' ELSE ''failure'' END COLLATE Latin1_General_100_BIN2,''system'' COLLATE Latin1_General_100_BIN2,CAST(NULL AS nvarchar(36)) COLLATE Latin1_General_100_BIN2,CAST(NULL AS nvarchar(36)) COLLATE Latin1_General_100_BIN2,NULL,NULL,NULL,NULL,CAST(NULL AS varchar(20)) COLLATE Latin1_General_100_BIN2,''aggregate'' COLLATE Latin1_General_100_BIN2,Id,Attempts FROM dbo.AuthSecurityBuckets WHERE PeriodStart>DATEADD(day,-7,SYSUTCDATETIME()))
 SELECT Id AS id,OccurredAt AS occurredAt,EventType AS eventType,Outcome AS outcome,ActorKind AS actorKind,ActingAccountId AS actingAccountId,TargetAccountId AS targetAccountId,
 ArticleId AS articleId,RevisionId AS revisionId,AuthorId AS authorId,ProfileRevisionId AS profileRevisionId,Role AS role,Reason AS reason,CorrelationId AS correlationId,Attempts AS attempts FROM events
 WHERE (@AccountId IS NULL OR ActingAccountId=@AccountId OR TargetAccountId=@AccountId) AND (@EventType IS NULL OR EventType=@EventType)
 AND (@From IS NULL OR OccurredAt>=@From) AND (@Until IS NULL OR OccurredAt<@Until)
 ORDER BY OccurredAt DESC,Id OFFSET ((@Page-1)*50) ROWS FETCH NEXT 51 ROWS ONLY;
END';
