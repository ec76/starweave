-- #69, app ADR 0002: one autosaved draft per author profile. Revisions,
-- submissions and decisions stay append-only; a submission now points at an
-- immutable snapshot of the draft taken at submit, and approval publishes that
-- snapshot (the Approved Version). Any draft edit withdraws an open submission.
-- Replaces dbo.AuthorProfileOperation in place, keeping its EXECUTE grant.
CREATE TABLE dbo.AuthorProfileDrafts (
 AuthorId uniqueidentifier NOT NULL CONSTRAINT PK_AuthorProfileDrafts PRIMARY KEY,
 DisplayName nvarchar(200) NULL,
 Biography nvarchar(max) NULL,
 PhotoUrl nvarchar(2048) NULL, PhotoAlt nvarchar(500) NULL, Affiliation nvarchar(300) NULL,
 Status varchar(20) NOT NULL CONSTRAINT CK_AuthorProfileDrafts_Status CHECK (Status IN ('editing','submitted','changes_requested')),
 RowVersion rowversion NOT NULL,
 UpdatedAt datetime2(3) NOT NULL CONSTRAINT DF_AuthorProfileDrafts_Updated DEFAULT SYSUTCDATETIME(),
 UpdatedByActorId uniqueidentifier NULL,
 CONSTRAINT CK_AuthorProfileDrafts_Biography CHECK (Biography IS NULL OR LEN(Biography) <= 4000),
 CONSTRAINT FK_AuthorProfileDrafts_Author FOREIGN KEY(AuthorId) REFERENCES dbo.Authors(Id),
 CONSTRAINT FK_AuthorProfileDrafts_Actor FOREIGN KEY(UpdatedByActorId) REFERENCES dbo.EditorialActors(Id)
);
-- Who shaped the draft since its last approval; counts as authorship for the
-- self-approval rule. Cleared at approval.
CREATE TABLE dbo.AuthorProfileDraftContributors (
 AuthorId uniqueidentifier NOT NULL,
 ActorId uniqueidentifier NOT NULL,
 CONSTRAINT PK_AuthorProfileDraftContributors PRIMARY KEY(AuthorId,ActorId),
 CONSTRAINT FK_AuthorProfileDraftContributors_Draft FOREIGN KEY(AuthorId) REFERENCES dbo.AuthorProfileDrafts(AuthorId),
 CONSTRAINT FK_AuthorProfileDraftContributors_Actor FOREIGN KEY(ActorId) REFERENCES dbo.EditorialActors(Id)
);
-- The contributor set copied at submit, so the self-approval check covers it.
CREATE TABLE dbo.AuthorProfileSubmissionContributors (
 SubmissionId uniqueidentifier NOT NULL,
 ActorId uniqueidentifier NOT NULL,
 CONSTRAINT PK_AuthorProfileSubmissionContributors PRIMARY KEY(SubmissionId,ActorId),
 CONSTRAINT FK_AuthorProfileSubmissionContributors_Submission FOREIGN KEY(SubmissionId) REFERENCES dbo.AuthorProfileSubmissions(Id),
 CONSTRAINT FK_AuthorProfileSubmissionContributors_Actor FOREIGN KEY(ActorId) REFERENCES dbo.EditorialActors(Id)
);
CREATE TABLE dbo.AuthorProfileSubmissionWithdrawals (
 SubmissionId uniqueidentifier NOT NULL CONSTRAINT PK_AuthorProfileSubmissionWithdrawals PRIMARY KEY,
 AuthorId uniqueidentifier NOT NULL,
 Reason varchar(20) NOT NULL CONSTRAINT CK_AuthorProfileSubmissionWithdrawals_Reason CHECK (Reason IN ('edited','copied','migration')),
 WithdrawnByActorId uniqueidentifier NULL,
 WithdrawnAt datetime2(3) NOT NULL CONSTRAINT DF_AuthorProfileSubmissionWithdrawals_Time DEFAULT SYSUTCDATETIME(),
 CONSTRAINT CK_AuthorProfileSubmissionWithdrawals_Actor CHECK (WithdrawnByActorId IS NOT NULL OR Reason='migration'),
 CONSTRAINT FK_AuthorProfileSubmissionWithdrawals_Submission FOREIGN KEY(AuthorId,SubmissionId) REFERENCES dbo.AuthorProfileSubmissions(AuthorId,Id),
 CONSTRAINT FK_AuthorProfileSubmissionWithdrawals_Actor FOREIGN KEY(WithdrawnByActorId) REFERENCES dbo.EditorialActors(Id)
);
EXEC sys.sp_executesql N'CREATE TRIGGER dbo.AuthorProfileSubmissionContributors_Immutable ON dbo.AuthorProfileSubmissionContributors INSTEAD OF UPDATE,DELETE AS BEGIN THROW 53320,''Profile history is immutable.'',1; END';
EXEC sys.sp_executesql N'CREATE TRIGGER dbo.AuthorProfileSubmissionWithdrawals_Immutable ON dbo.AuthorProfileSubmissionWithdrawals INSTEAD OF UPDATE,DELETE AS BEGIN THROW 53320,''Profile history is immutable.'',1; END';

-- New profile event types: a submission withdrawn by an edit, and an approved
-- version copied into the draft. profile_saved stays valid for earlier rows.
ALTER TABLE dbo.ActivityEvents DROP CONSTRAINT CK_ActivityEvents_Type, CK_ActivityEvents_Target;
EXEC sys.sp_executesql N'ALTER TABLE dbo.ActivityEvents ADD
 CONSTRAINT CK_ActivityEvents_Type CHECK (EventType IN (
  ''account_created'',''account_bootstrapped'',''setup_completed'',''role_granted'',''role_revoked'',
  ''account_enabled'',''account_disabled'',''login'',''logout'',''sessions_revoked'',''password_reset'',''auth_cutover'',''invitation_renewed'',
  ''article_created'',''article_edited'',''article_archived'',''article_submitted'',''changes_requested'',
  ''article_approved'',''article_published'',''article_unpublished'',
  ''profile_saved'',''profile_submitted'',''profile_changes_requested'',''profile_approved'',
  ''profile_withdrawn'',''profile_copied_to_draft'')),
 CONSTRAINT CK_ActivityEvents_Target CHECK (
  (EventType IN (''article_created'',''article_edited'',''article_archived'',''article_submitted'',''changes_requested'',''article_approved'',''article_published'',''article_unpublished'')
   AND ArticleId IS NOT NULL AND RevisionId IS NOT NULL AND AuthorId IS NULL AND ProfileRevisionId IS NULL)
  OR (EventType IN (''profile_saved'',''profile_submitted'',''profile_changes_requested'',''profile_approved'',''profile_withdrawn'',''profile_copied_to_draft'')
   AND AuthorId IS NOT NULL AND ProfileRevisionId IS NOT NULL AND ArticleId IS NULL AND RevisionId IS NULL)
  OR (EventType NOT IN (''article_created'',''article_edited'',''article_archived'',''article_submitted'',''changes_requested'',''article_approved'',''article_published'',''article_unpublished'',
   ''profile_saved'',''profile_submitted'',''profile_changes_requested'',''profile_approved'',''profile_withdrawn'',''profile_copied_to_draft'')
   AND AuthorId IS NULL AND ProfileRevisionId IS NULL AND (EventType=''auth_cutover'' OR TargetAccountId IS NOT NULL)))';

-- Existing data (ADR 0002). Each profile's draft starts from its latest revision.
EXEC sys.sp_executesql N'INSERT dbo.AuthorProfileDrafts(AuthorId,DisplayName,Biography,PhotoUrl,PhotoAlt,Affiliation,Status,UpdatedAt,UpdatedByActorId)
 SELECT p.Id,v.DisplayName,v.Biography,v.PhotoUrl,v.PhotoAlt,v.Affiliation,
  CASE
   WHEN s.Id IS NOT NULL AND s.RevisionId=p.LatestProfileRevisionId THEN ''submitted''
   WHEN d.Decision=''changes_requested'' AND ls.RevisionId=p.LatestProfileRevisionId THEN ''changes_requested''
   ELSE ''editing'' END,
  v.SavedAt,v.SavedByActorId
 FROM dbo.Authors p
 JOIN dbo.AuthorProfileRevisions v ON v.AuthorId=p.Id AND v.Id=p.LatestProfileRevisionId
 LEFT JOIN dbo.AuthorProfileSubmissions s ON s.AuthorId=p.Id AND s.Id=p.OpenProfileSubmissionId
 OUTER APPLY (SELECT TOP(1) x.Id,x.RevisionId FROM dbo.AuthorProfileSubmissions x WHERE x.AuthorId=p.Id ORDER BY x.SubmittedAt DESC,x.Id) ls
 LEFT JOIN dbo.AuthorProfileReviewDecisions d ON d.SubmissionId=ls.Id';
-- An open submission of an older revision no longer matches the draft: withdraw it.
EXEC sys.sp_executesql N'INSERT dbo.AuthorProfileSubmissionWithdrawals(SubmissionId,AuthorId,Reason)
 SELECT s.Id,p.Id,''migration'' FROM dbo.Authors p
 JOIN dbo.AuthorProfileSubmissions s ON s.AuthorId=p.Id AND s.Id=p.OpenProfileSubmissionId
 WHERE s.RevisionId<>p.LatestProfileRevisionId;
INSERT dbo.ActivityEvents(Id,EventType,Outcome,ActorKind,AuthorId,ProfileRevisionId,Reason,CorrelationId)
 SELECT NEWID(),''profile_withdrawn'',''success'',''system'',s.AuthorId,s.RevisionId,''cutover'',s.Id
 FROM dbo.AuthorProfileSubmissionWithdrawals w JOIN dbo.AuthorProfileSubmissions s ON s.Id=w.SubmissionId WHERE w.Reason=''migration'';
UPDATE p SET OpenProfileSubmissionId=NULL FROM dbo.Authors p
 JOIN dbo.AuthorProfileSubmissionWithdrawals w ON w.SubmissionId=p.OpenProfileSubmissionId AND w.Reason=''migration'';';
-- Contributors: savers of the revisions after the last approved one, up to the latest.
EXEC sys.sp_executesql N'INSERT dbo.AuthorProfileDraftContributors(AuthorId,ActorId)
 SELECT DISTINCT p.Id,v.SavedByActorId FROM dbo.Authors p
 JOIN dbo.AuthorProfileRevisions l ON l.Id=p.LatestProfileRevisionId
 LEFT JOIN dbo.AuthorProfileRevisions a ON a.Id=p.ApprovedProfileRevisionId
 JOIN dbo.AuthorProfileRevisions v ON v.AuthorId=p.Id AND v.RevisionNumber>ISNULL(a.RevisionNumber,0) AND v.RevisionNumber<=l.RevisionNumber
 WHERE v.SavedByActorId IS NOT NULL;
INSERT dbo.AuthorProfileSubmissionContributors(SubmissionId,ActorId)
 SELECT p.OpenProfileSubmissionId,c.ActorId FROM dbo.Authors p
 JOIN dbo.AuthorProfileDraftContributors c ON c.AuthorId=p.Id WHERE p.OpenProfileSubmissionId IS NOT NULL;';

EXEC sys.sp_executesql N'CREATE OR ALTER PROCEDURE dbo.AuthorProfileOperation
 @SessionId nvarchar(36), @Action varchar(20), @ProfileId uniqueidentifier=NULL, @ExpectedRevisionId uniqueidentifier=NULL,
 @DisplayName nvarchar(200)=NULL,@Biography nvarchar(max)=NULL,@PhotoUrl nvarchar(2048)=NULL,@PhotoAlt nvarchar(500)=NULL,@Affiliation nvarchar(300)=NULL,
 @SubmissionId uniqueidentifier=NULL,@Feedback nvarchar(max)=NULL,@Page int=NULL,
 @ExpectedRowVersion binary(8)=NULL,@RevisionId uniqueidentifier=NULL
AS
BEGIN
 SET NOCOUNT ON; SET XACT_ABORT ON;
 BEGIN TRANSACTION;
 BEGIN TRY
  DECLARE @lock int,@actor uniqueidentifier,@user nvarchar(36),@name nvarchar(200),@writer bit=0,@approver bit=0,@admin bit=0,
   @latest uniqueidentifier,@approved uniqueidentifier,@open uniqueidentifier,@owner uniqueidentifier,@revision uniqueidentifier=NEWID(),@number int,
   @submittedRevision uniqueidentifier,@submitter uniqueidentifier,@self bit=0,@decision uniqueidentifier=NEWID(),
   @status varchar(20),@rowVersion binary(8),@withdrawReason varchar(20);
  -- Same lock as account role changes, disablement and session revocation.
  EXEC @lock=sys.sp_getapplock @Resource=N''CalledTogether:accounts:administration'',@LockMode=''Exclusive'',@LockOwner=''Transaction'',@LockTimeout=5000;
  IF @lock<0 THROW 53503,''Profiles are busy. Try again.'',1;
  SELECT @actor=u.actorId,@user=u.id,@name=u.name FROM dbo.AuthSessions s JOIN dbo.AuthUsers u ON u.id=s.userId
   WHERE s.id=@SessionId AND s.expiresAt>SYSUTCDATETIME() AND u.disabled=0 AND u.activatedAt IS NOT NULL AND u.emailVerified=1
    AND EXISTS(SELECT 1 FROM dbo.AuthInvitations i WHERE i.UserId=u.id AND i.AcceptedAt IS NOT NULL);
  IF @actor IS NULL THROW 53303,''Editorial access required.'',1;
  IF EXISTS(SELECT 1 FROM dbo.AuthRoleAssignments WHERE UserId=@user AND Role=''Writer'') SET @writer=1;
  IF EXISTS(SELECT 1 FROM dbo.AuthRoleAssignments WHERE UserId=@user AND Role=''Approver'') SET @approver=1;
  IF EXISTS(SELECT 1 FROM dbo.AuthRoleAssignments WHERE UserId=@user AND Role=''Administrator'') SET @admin=1;
  -- save was the revision-per-save action; pages from before 0012 must reload.
  IF @Action=''save'' THROW 53300,''Reload the page to keep editing.'',1;
  IF @Action IS NULL OR @Action NOT IN (''read'',''autosave'',''list'',''submit'',''copy_to_draft'',''review_list'',''review_read'',''request_changes'',''approve'')
   THROW 53300,''Invalid profile operation.'',1;
  IF @Action IN (''read'',''autosave'',''list'',''submit'',''copy_to_draft'') AND @writer=0 THROW 53303,''Writer access required.'',1;
  IF @Action IN (''review_list'',''review_read'',''request_changes'',''approve'') AND @approver=0 THROW 53303,''Approver access required.'',1;
  IF @Action=''list''
  BEGIN
   SELECT p.Id AS id,COALESCE(d.DisplayName,p.DisplayName) AS displayName FROM dbo.Authors p
    LEFT JOIN dbo.AuthorProfileDrafts d ON d.AuthorId=p.Id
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
   IF @Page IS NULL SET @Page=1;
   IF @Page<1 OR @Page>10000 THROW 53300,''Invalid review page.'',1;
   WITH latest AS (
    SELECT d.Id AS DecisionId,s.AuthorId,s.RevisionId,d.Decision,d.ReviewerName,d.DecidedAt,d.SelfReview,
     ROW_NUMBER() OVER (PARTITION BY s.AuthorId ORDER BY d.DecidedAt DESC,d.Id) AS Position
    FROM dbo.AuthorProfileReviewDecisions d JOIN dbo.AuthorProfileSubmissions s ON s.Id=d.SubmissionId)
   SELECT l.DecisionId AS decisionId,l.AuthorId AS id,v.DisplayName AS displayName,v.RevisionNumber AS revisionNumber,
    l.Decision AS decision,l.ReviewerName AS reviewedBy,l.DecidedAt AS decidedAt,l.SelfReview AS selfReview
    FROM latest l JOIN dbo.AuthorProfileRevisions v ON v.AuthorId=l.AuthorId AND v.Id=l.RevisionId
    WHERE l.Position=1
    ORDER BY l.DecidedAt DESC,l.AuthorId OFFSET ((@Page-1)*25) ROWS FETCH NEXT 26 ROWS ONLY;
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
  SELECT @status=Status,@rowVersion=RowVersion FROM dbo.AuthorProfileDrafts WHERE AuthorId=@ProfileId;
  IF @Action IN (''autosave'',''copy_to_draft'')
  BEGIN
   -- The writer changes exactly the draft they last saw (null for a first save).
   IF (@rowVersion<>@ExpectedRowVersion OR (@rowVersion IS NULL AND @ExpectedRowVersion IS NOT NULL)
    OR (@rowVersion IS NOT NULL AND @ExpectedRowVersion IS NULL))
    THROW 53309,''Profile changed in another tab. Reload before editing.'',1;
   IF @Action=''copy_to_draft''
   BEGIN
    -- Only an approved version of this profile can be copied into its draft.
    IF @RevisionId IS NULL OR NOT EXISTS(
     SELECT 1 FROM dbo.AuthorProfileSubmissions s JOIN dbo.AuthorProfileReviewDecisions d ON d.SubmissionId=s.Id AND d.Decision=''approved''
     WHERE s.AuthorId=@ProfileId AND s.RevisionId=@RevisionId)
     AND NOT EXISTS(SELECT 1 FROM dbo.AuthorProfileRevisions WHERE AuthorId=@ProfileId AND Id=@RevisionId AND Source=''legacy_publication'')
     THROW 53309,''That version is not an approved version of this profile.'',1;
    SELECT @DisplayName=DisplayName,@Biography=Biography,@PhotoUrl=PhotoUrl,@PhotoAlt=PhotoAlt,@Affiliation=Affiliation
     FROM dbo.AuthorProfileRevisions WHERE Id=@RevisionId;
    SET @withdrawReason=''copied'';
   END
   ELSE SET @withdrawReason=''edited'';
   -- Blank fields are stored as NULL, as revisions always were.
   SELECT @DisplayName=NULLIF(LTRIM(RTRIM(@DisplayName)),N''''),@Biography=NULLIF(LTRIM(RTRIM(@Biography)),N''''),
    @PhotoUrl=NULLIF(LTRIM(RTRIM(@PhotoUrl)),N''''),@PhotoAlt=NULLIF(LTRIM(RTRIM(@PhotoAlt)),N''''),
    @Affiliation=NULLIF(LTRIM(RTRIM(@Affiliation)),N'''');
   IF LEN(@Biography)>4000 THROW 53300,''Invalid profile content.'',1;
   IF @ProfileId IS NULL
   BEGIN
    SET @ProfileId=NEWID();
    INSERT dbo.Authors(Id,Slug,DisplayName,ActorId)
     VALUES(@ProfileId,LOWER(CONVERT(varchar(36),@ProfileId)),COALESCE(NULLIF(LTRIM(RTRIM(@DisplayName)),N''''),N''New author''),@actor);
   END;
   IF @status IS NULL
    INSERT dbo.AuthorProfileDrafts(AuthorId,DisplayName,Biography,PhotoUrl,PhotoAlt,Affiliation,Status,UpdatedByActorId)
     VALUES(@ProfileId,@DisplayName,@Biography,@PhotoUrl,@PhotoAlt,@Affiliation,''editing'',@actor);
   ELSE
    UPDATE dbo.AuthorProfileDrafts SET DisplayName=@DisplayName,Biography=@Biography,PhotoUrl=@PhotoUrl,PhotoAlt=@PhotoAlt,
     Affiliation=@Affiliation,Status=''editing'',UpdatedAt=SYSUTCDATETIME(),UpdatedByActorId=@actor WHERE AuthorId=@ProfileId;
   -- Any edit withdraws an open submission: what the reviewer saw is no longer the draft.
   IF @open IS NOT NULL
   BEGIN
    SELECT @submittedRevision=RevisionId FROM dbo.AuthorProfileSubmissions WHERE Id=@open;
    INSERT dbo.AuthorProfileSubmissionWithdrawals(SubmissionId,AuthorId,Reason,WithdrawnByActorId) VALUES(@open,@ProfileId,@withdrawReason,@actor);
    UPDATE dbo.Authors SET OpenProfileSubmissionId=NULL,UpdatedAt=SYSUTCDATETIME() WHERE Id=@ProfileId;
    INSERT dbo.ActivityEvents(Id,EventType,Outcome,ActorKind,ActingAccountId,AuthorId,ProfileRevisionId,Reason,CorrelationId)
     VALUES(NEWID(),''profile_withdrawn'',''success'',''account'',@user,@ProfileId,@submittedRevision,''completed'',@open);
   END;
   IF NOT EXISTS(SELECT 1 FROM dbo.AuthorProfileDraftContributors WHERE AuthorId=@ProfileId AND ActorId=@actor)
    INSERT dbo.AuthorProfileDraftContributors(AuthorId,ActorId) VALUES(@ProfileId,@actor);
   IF @Action=''copy_to_draft''
    INSERT dbo.ActivityEvents(Id,EventType,Outcome,ActorKind,ActingAccountId,AuthorId,ProfileRevisionId,Reason,CorrelationId)
     VALUES(NEWID(),''profile_copied_to_draft'',''success'',''account'',@user,@ProfileId,@RevisionId,''completed'',NEWID());
   SELECT @ProfileId AS id,RowVersion AS rowVersion FROM dbo.AuthorProfileDrafts WHERE AuthorId=@ProfileId;
  END
  ELSE IF @Action=''submit''
  BEGIN
   IF @status IS NULL OR @ExpectedRowVersion IS NULL OR @rowVersion<>@ExpectedRowVersion
    THROW 53309,''Profile changed. Reload before submitting.'',1;
   IF @open IS NOT NULL OR @status=''submitted'' THROW 53309,''This profile is already awaiting review.'',1;
   SELECT @DisplayName=DisplayName,@Biography=Biography,@PhotoUrl=PhotoUrl,@PhotoAlt=PhotoAlt,@Affiliation=Affiliation
    FROM dbo.AuthorProfileDrafts WHERE AuthorId=@ProfileId;
   IF @DisplayName IS NULL OR LEN(LTRIM(RTRIM(@DisplayName)))=0 OR LEN(@Biography)>4000
    OR (@PhotoUrl IS NULL AND @PhotoAlt IS NOT NULL) OR (@PhotoUrl IS NOT NULL AND (@PhotoUrl NOT LIKE N''https://%'' OR @PhotoAlt IS NULL))
    THROW 53300,''Invalid profile content.'',1;
   -- Binary comparison, as in the editor: a capitalization fix is a change.
   IF EXISTS(SELECT 1 FROM dbo.AuthorProfileRevisions WHERE Id=@approved
    AND DisplayName COLLATE Latin1_General_100_BIN2=@DisplayName COLLATE Latin1_General_100_BIN2
    AND ISNULL(Biography,N'''') COLLATE Latin1_General_100_BIN2=ISNULL(@Biography,N'''') COLLATE Latin1_General_100_BIN2
    AND ISNULL(PhotoUrl,N'''') COLLATE Latin1_General_100_BIN2=ISNULL(@PhotoUrl,N'''') COLLATE Latin1_General_100_BIN2
    AND ISNULL(PhotoAlt,N'''') COLLATE Latin1_General_100_BIN2=ISNULL(@PhotoAlt,N'''') COLLATE Latin1_General_100_BIN2
    AND ISNULL(Affiliation,N'''') COLLATE Latin1_General_100_BIN2=ISNULL(@Affiliation,N'''') COLLATE Latin1_General_100_BIN2)
    THROW 53300,''Nothing to submit: the draft matches the public profile.'',1;
   -- The reviewer sees an immutable snapshot of the draft as submitted.
   SELECT @number=ISNULL(MAX(RevisionNumber),0)+1 FROM dbo.AuthorProfileRevisions WHERE AuthorId=@ProfileId;
   INSERT dbo.AuthorProfileRevisions(Id,AuthorId,RevisionNumber,DisplayName,Biography,PhotoUrl,PhotoAlt,Affiliation,SavedByActorId,SavedByName,Source)
    VALUES(@revision,@ProfileId,@number,@DisplayName,@Biography,@PhotoUrl,@PhotoAlt,@Affiliation,@actor,@name,''save'');
   SET @SubmissionId=NEWID();
   INSERT dbo.AuthorProfileSubmissions(Id,AuthorId,RevisionId,SubmittedByActorId,SubmittedByName)
    VALUES(@SubmissionId,@ProfileId,@revision,@actor,@name);
   INSERT dbo.AuthorProfileSubmissionContributors(SubmissionId,ActorId)
    SELECT @SubmissionId,ActorId FROM dbo.AuthorProfileDraftContributors WHERE AuthorId=@ProfileId;
   UPDATE dbo.Authors SET LatestProfileRevisionId=@revision,OpenProfileSubmissionId=@SubmissionId,UpdatedAt=SYSUTCDATETIME() WHERE Id=@ProfileId;
   UPDATE dbo.AuthorProfileDrafts SET Status=''submitted'' WHERE AuthorId=@ProfileId;
   INSERT dbo.ActivityEvents(Id,EventType,Outcome,ActorKind,ActingAccountId,AuthorId,ProfileRevisionId,Reason,CorrelationId)
    VALUES(NEWID(),''profile_submitted'',''success'',''account'',@user,@ProfileId,@revision,''completed'',@SubmissionId);
   SELECT @SubmissionId AS id,RowVersion AS rowVersion FROM dbo.AuthorProfileDrafts WHERE AuthorId=@ProfileId;
  END
  ELSE IF @Action IN (''request_changes'',''approve'')
  BEGIN
   -- Only the open submission can be decided; an edit would have withdrawn it.
   SELECT @submittedRevision=s.RevisionId,@submitter=s.SubmittedByActorId,@number=v.RevisionNumber
    FROM dbo.AuthorProfileSubmissions s JOIN dbo.AuthorProfileRevisions v ON v.AuthorId=s.AuthorId AND v.Id=s.RevisionId
    WHERE s.Id=@SubmissionId AND s.AuthorId=@ProfileId;
   IF @submittedRevision IS NULL OR @open IS NULL OR @open<>@SubmissionId
    OR @ExpectedRevisionId IS NULL OR @ExpectedRevisionId<>@submittedRevision
    THROW 53309,''This submission is no longer awaiting review. Reload.'',1;
   IF @Feedback IS NOT NULL AND LEN(LTRIM(RTRIM(@Feedback)))=0 SET @Feedback=NULL;
   IF LEN(@Feedback)>4000 OR (@Action=''request_changes'' AND @Feedback IS NULL)
    THROW 53300,''Invalid review feedback.'',1;
   -- Authorship: the owner, the submitter, or anyone who shaped the submitted draft.
   IF @owner=@actor OR @submitter=@actor
    OR EXISTS(SELECT 1 FROM dbo.AuthorProfileSubmissionContributors WHERE SubmissionId=@SubmissionId AND ActorId=@actor)
    SET @self=1;
   IF @self=1 AND (@admin=0 OR @writer=0) THROW 53303,''An independent Approver must review this profile.'',1;
   IF @Action=''approve'' AND EXISTS(SELECT 1 FROM dbo.AuthorProfileRevisions WHERE AuthorId=@ProfileId AND Id=@approved AND RevisionNumber>=@number)
    THROW 53309,''A newer version is already public.'',1;
   INSERT dbo.AuthorProfileReviewDecisions(Id,SubmissionId,Decision,Feedback,ReviewerActorId,ReviewerName,SelfReview)
    VALUES(@decision,@SubmissionId,CASE @Action WHEN ''approve'' THEN ''approved'' ELSE ''changes_requested'' END,@Feedback,@actor,@name,@self);
   UPDATE dbo.Authors SET OpenProfileSubmissionId=NULL,
    ApprovedProfileRevisionId=CASE WHEN @Action=''approve'' THEN @submittedRevision ELSE ApprovedProfileRevisionId END,
    UpdatedAt=SYSUTCDATETIME() WHERE Id=@ProfileId;
   UPDATE dbo.AuthorProfileDrafts SET Status=CASE @Action WHEN ''approve'' THEN ''editing'' ELSE ''changes_requested'' END WHERE AuthorId=@ProfileId;
   IF @Action=''approve'' DELETE dbo.AuthorProfileDraftContributors WHERE AuthorId=@ProfileId;
   INSERT dbo.ActivityEvents(Id,EventType,Outcome,ActorKind,ActingAccountId,AuthorId,ProfileRevisionId,Reason,CorrelationId)
    VALUES(NEWID(),CASE @Action WHEN ''approve'' THEN ''profile_approved'' ELSE ''profile_changes_requested'' END,''success'',''account'',@user,
     @ProfileId,@submittedRevision,CASE WHEN @Action=''approve'' AND @self=1 THEN ''self_approval'' ELSE ''completed'' END,@SubmissionId);
   SELECT @decision AS id;
  END
  ELSE
  BEGIN
   -- read and review_read: 1) header with the draft, 2) approved versions (newest
   -- first), 3) submissions with decisions and withdrawals, 4) contributors
   -- of the open submission.
   SELECT p.Id AS id,p.ApprovedProfileRevisionId AS approvedRevisionId,p.OpenProfileSubmissionId AS openSubmissionId,p.ActorId AS ownerActorId,
    d.Status AS status,d.RowVersion AS rowVersion,d.UpdatedAt AS updatedAt,
    COALESCE(d.DisplayName,N'''') AS displayName,COALESCE(d.Biography,N'''') AS biography,COALESCE(d.PhotoUrl,N'''') AS photoUrl,
    COALESCE(d.PhotoAlt,N'''') AS photoAlt,COALESCE(d.Affiliation,N'''') AS affiliation
    FROM dbo.Authors p LEFT JOIN dbo.AuthorProfileDrafts d ON d.AuthorId=p.Id WHERE p.Id=@ProfileId;
   SELECT v.Id AS id,v.RevisionNumber AS number,v.DisplayName AS displayName,COALESCE(v.Biography,N'''') AS biography,
    COALESCE(v.PhotoUrl,N'''') AS photoUrl,COALESCE(v.PhotoAlt,N'''') AS photoAlt,COALESCE(v.Affiliation,N'''') AS affiliation,
    v.SavedByActorId AS actorId,v.SavedByName AS savedBy,v.SavedAt AS savedAt,
    COALESCE(d.ReviewerName,N''Legacy profile'') AS approvedBy,COALESCE(d.DecidedAt,v.SavedAt) AS approvedAt
    FROM dbo.AuthorProfileRevisions v
    LEFT JOIN dbo.AuthorProfileSubmissions s ON s.AuthorId=v.AuthorId AND s.RevisionId=v.Id
    LEFT JOIN dbo.AuthorProfileReviewDecisions d ON d.SubmissionId=s.Id AND d.Decision=''approved''
    WHERE v.AuthorId=@ProfileId AND (d.Id IS NOT NULL OR v.Source=''legacy_publication'')
    ORDER BY v.RevisionNumber DESC;
   SELECT s.Id AS id,s.RevisionId AS revisionId,s.SubmittedByActorId AS submittedByActorId,s.SubmittedByName AS submittedBy,s.SubmittedAt AS submittedAt,
    d.Decision AS decision,d.Feedback AS feedback,d.ReviewerName AS reviewedBy,d.DecidedAt AS decidedAt,d.SelfReview AS selfReview,
    w.WithdrawnAt AS withdrawnAt
    FROM dbo.AuthorProfileSubmissions s JOIN dbo.AuthorProfileRevisions v ON v.AuthorId=s.AuthorId AND v.Id=s.RevisionId
    LEFT JOIN dbo.AuthorProfileReviewDecisions d ON d.SubmissionId=s.Id
    LEFT JOIN dbo.AuthorProfileSubmissionWithdrawals w ON w.SubmissionId=s.Id
    WHERE s.AuthorId=@ProfileId ORDER BY s.SubmittedAt DESC,s.Id;
   SELECT c.ActorId AS actorId FROM dbo.AuthorProfileSubmissionContributors c
    JOIN dbo.Authors p ON p.OpenProfileSubmissionId=c.SubmissionId WHERE p.Id=@ProfileId;
   -- review_read also needs the open submission''s snapshot, which may not be approved.
   IF @Action=''review_read''
    SELECT v.Id AS id,v.RevisionNumber AS number,v.DisplayName AS displayName,COALESCE(v.Biography,N'''') AS biography,
     COALESCE(v.PhotoUrl,N'''') AS photoUrl,COALESCE(v.PhotoAlt,N'''') AS photoAlt,COALESCE(v.Affiliation,N'''') AS affiliation,
     v.SavedByActorId AS actorId,v.SavedByName AS savedBy,v.SavedAt AS savedAt
     FROM dbo.AuthorProfileRevisions v JOIN dbo.AuthorProfileSubmissions s ON s.AuthorId=v.AuthorId AND s.RevisionId=v.Id
     WHERE s.AuthorId=@ProfileId ORDER BY v.RevisionNumber DESC;
  END;
  COMMIT;
 END TRY
 BEGIN CATCH
  IF @@TRANCOUNT>0 ROLLBACK;
  THROW;
 END CATCH
END';
