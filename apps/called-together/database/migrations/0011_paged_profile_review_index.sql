-- #26 review follow-up: review_list returns every reviewed profile (one row per
-- profile with its latest decision), paged 25 at a time, instead of only the 50
-- most recent decisions. 0010 is already applied in some databases and is not
-- rewritten; this replaces the procedure in place, keeping its EXECUTE grant.
EXEC sys.sp_executesql N'CREATE OR ALTER PROCEDURE dbo.AuthorProfileOperation
 @SessionId nvarchar(36), @Action varchar(20), @ProfileId uniqueidentifier=NULL, @ExpectedRevisionId uniqueidentifier=NULL,
 @DisplayName nvarchar(200)=NULL,@Biography nvarchar(max)=NULL,@PhotoUrl nvarchar(2048)=NULL,@PhotoAlt nvarchar(500)=NULL,@Affiliation nvarchar(300)=NULL,
 @SubmissionId uniqueidentifier=NULL,@Feedback nvarchar(max)=NULL,@Page int=NULL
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
   -- Every reviewed profile stays findable: one row per profile with its latest
   -- decision, newest first, 25 per page (26 fetched to detect a further page).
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
