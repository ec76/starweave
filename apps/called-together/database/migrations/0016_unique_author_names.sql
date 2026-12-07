-- #85, spec #83, app ADR 0003: every Author's name is unique. An Author's
-- Draft name and Published name must not match another Author's Draft or
-- Published name; its own two names may match each other. Names match after
-- trimming and collapsing inner spacing, ignoring case but not accents.
--
-- dbo.AuthorNames keeps the normalised key of each Author's current names, one
-- owner per key (its primary key). Triggers on dbo.AuthorProfileDrafts and
-- dbo.Authors keep it in step in the same transaction as every write and raise
-- 53310 when a name is taken, so nothing is saved. Authors.DisplayName, the copy
-- set at creation, is not one of the names. The procedure re-checks on submit
-- and approval and drops the unpaged list action that 0015 kept for the rollout.
--
-- dbo.RebuildAuthorNames fills the table. If any names clash it stops with
-- 53311 listing the clashing Authors, which aborts this migration: nothing is
-- renamed or deleted. Rename the clashing Authors first.

-- Tabs, line breaks and no-break spaces count as spaces; runs of spaces count
-- as one; leading and trailing spaces are ignored. A blank name has no key.
EXEC sys.sp_executesql N'CREATE FUNCTION dbo.AuthorNameKey(@Name nvarchar(200)) RETURNS nvarchar(200) WITH SCHEMABINDING AS
BEGIN
 DECLARE @key nvarchar(200)=REPLACE(REPLACE(REPLACE(REPLACE(@Name COLLATE Latin1_General_100_BIN2,
  NCHAR(9),N'' ''),NCHAR(10),N'' ''),NCHAR(13),N'' ''),NCHAR(160),N'' '');
 WHILE CHARINDEX(N''  '',@key)>0 SET @key=REPLACE(@key,N''  '',N'' '');
 RETURN NULLIF(LTRIM(RTRIM(@key)),N'''');
END';

-- The key compares ignoring case and width but not accents.
CREATE TABLE dbo.AuthorNames (
 NameKey nvarchar(200) COLLATE Latin1_General_100_CI_AS NOT NULL CONSTRAINT PK_AuthorNames PRIMARY KEY,
 -- Names go with their Author, so removing an Author (a demo reset) needs no extra step.
 AuthorId uniqueidentifier NOT NULL CONSTRAINT FK_AuthorNames_Author FOREIGN KEY REFERENCES dbo.Authors(Id) ON DELETE CASCADE,
 INDEX IX_AuthorNames_Author (AuthorId)
);

-- Each Author's current names: the Draft name and the Published name (the
-- approved revision's). UNION compares the keys ignoring case, so an Author
-- whose two names match has one row.
EXEC sys.sp_executesql N'CREATE VIEW dbo.AuthorCurrentNames AS
SELECT AuthorId,NameKey FROM (
 SELECT d.AuthorId,dbo.AuthorNameKey(d.DisplayName) COLLATE Latin1_General_100_CI_AS AS NameKey FROM dbo.AuthorProfileDrafts d
 UNION
 SELECT p.Id,dbo.AuthorNameKey(v.DisplayName) COLLATE Latin1_General_100_CI_AS FROM dbo.Authors p
  JOIN dbo.AuthorProfileRevisions v ON v.AuthorId=p.Id AND v.Id=p.ApprovedProfileRevisionId) n
WHERE NameKey IS NOT NULL';

-- The two triggers share one body: refuse a key another Author holds, then
-- replace the changed Authors' keys.
DECLARE @claim nvarchar(max)=N'
 DECLARE @names TABLE(AuthorId uniqueidentifier NOT NULL,NameKey nvarchar(200) COLLATE Latin1_General_100_CI_AS NOT NULL);
 INSERT @names SELECT n.AuthorId,n.NameKey FROM dbo.AuthorCurrentNames n JOIN @authors a ON a.Id=n.AuthorId;
 IF EXISTS(SELECT 1 FROM @names n JOIN dbo.AuthorNames c ON c.NameKey=n.NameKey
   WHERE c.AuthorId NOT IN (SELECT Id FROM @authors))
  OR EXISTS(SELECT 1 FROM @names GROUP BY NameKey HAVING COUNT(DISTINCT AuthorId)>1)
  THROW 53310,''Another author already uses this name.'',1;
 DELETE dbo.AuthorNames WHERE AuthorId IN (SELECT Id FROM @authors);
 INSERT dbo.AuthorNames(NameKey,AuthorId) SELECT NameKey,AuthorId FROM @names GROUP BY NameKey,AuthorId;
END';
DECLARE @trigger nvarchar(max)=N'CREATE TRIGGER dbo.AuthorProfileDrafts_Names ON dbo.AuthorProfileDrafts AFTER INSERT,UPDATE,DELETE AS
BEGIN
 SET NOCOUNT ON;
 -- Status and content updates leave the name alone.
 IF EXISTS(SELECT 1 FROM inserted) AND EXISTS(SELECT 1 FROM deleted) AND NOT UPDATE(DisplayName) RETURN;
 DECLARE @authors TABLE(Id uniqueidentifier PRIMARY KEY);
 INSERT @authors SELECT AuthorId FROM inserted UNION SELECT AuthorId FROM deleted;
 IF NOT EXISTS(SELECT 1 FROM @authors) RETURN;'+@claim;
EXEC sys.sp_executesql @trigger;
SET @trigger=N'CREATE TRIGGER dbo.Authors_Names ON dbo.Authors AFTER INSERT,UPDATE AS
BEGIN
 SET NOCOUNT ON;
 -- Approval changes the Published name; other columns are not names.
 IF NOT UPDATE(ApprovedProfileRevisionId) RETURN;
 DECLARE @authors TABLE(Id uniqueidentifier PRIMARY KEY);
 INSERT @authors SELECT Id FROM inserted;
 IF NOT EXISTS(SELECT 1 FROM @authors) RETURN;'+@claim;
EXEC sys.sp_executesql @trigger;

-- Operators: refills dbo.AuthorNames from every Author's current names, or
-- stops listing each clashing key with its Authors. No runtime grant.
EXEC sys.sp_executesql N'CREATE PROCEDURE dbo.RebuildAuthorNames AS
BEGIN
 SET NOCOUNT ON; SET XACT_ABORT ON;
 DECLARE @clashes nvarchar(max),@message nvarchar(2048);
 WITH clashing AS (SELECT NameKey FROM dbo.AuthorCurrentNames GROUP BY NameKey HAVING COUNT(DISTINCT AuthorId)>1)
 SELECT @clashes=STRING_AGG(CONVERT(nvarchar(max),N''"''+c.NameKey+N''" (''+ids.list+N'')''),N''; '') WITHIN GROUP (ORDER BY c.NameKey)
  FROM clashing c CROSS APPLY (
   SELECT STRING_AGG(CONVERT(nvarchar(max),LOWER(CONVERT(nvarchar(36),n.AuthorId))),N'', '') WITHIN GROUP (ORDER BY n.AuthorId) AS list
   FROM dbo.AuthorCurrentNames n WHERE n.NameKey=c.NameKey) ids;
 IF @clashes IS NOT NULL
 BEGIN
  SET @message=N''Duplicate Author names; nothing was changed. Rename these Authors first: ''
   +CASE WHEN LEN(@clashes)>1900 THEN LEFT(@clashes,1900)+N''...'' ELSE @clashes END;
  THROW 53311,@message,1;
 END;
 DELETE dbo.AuthorNames;
 INSERT dbo.AuthorNames(NameKey,AuthorId) SELECT NameKey,AuthorId FROM dbo.AuthorCurrentNames GROUP BY NameKey,AuthorId;
END';
-- The triggers exist first, so their schema locks hold off any write until
-- this migration commits; then the table is filled, or the migration stops.
EXEC dbo.RebuildAuthorNames;

-- Replaces dbo.AuthorProfileOperation in place, keeping its EXECUTE grant:
-- no list action, and the name re-checked on submit and approval.
EXEC sys.sp_executesql N'CREATE OR ALTER PROCEDURE dbo.AuthorProfileOperation
 @SessionId nvarchar(36), @Action varchar(20), @ProfileId uniqueidentifier=NULL, @ExpectedRevisionId uniqueidentifier=NULL,
 @DisplayName nvarchar(200)=NULL,@Biography nvarchar(max)=NULL,@PhotoUrl nvarchar(2048)=NULL,@PhotoAlt nvarchar(500)=NULL,@Affiliation nvarchar(300)=NULL,
 @SubmissionId uniqueidentifier=NULL,@Feedback nvarchar(max)=NULL,@Page int=NULL,
 @ExpectedRowVersion binary(8)=NULL,@RevisionId uniqueidentifier=NULL,@Query nvarchar(200)=NULL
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
  IF @Action IS NULL OR @Action NOT IN (''read'',''autosave'',''search'',''submit'',''copy_to_draft'',''review_list'',''review_read'',''request_changes'',''approve'')
   THROW 53300,''Invalid profile operation.'',1;
  IF @Action IN (''read'',''autosave'',''search'',''submit'',''copy_to_draft'') AND @writer=0 THROW 53303,''Writer access required.'',1;
  IF @Action IN (''review_list'',''review_read'',''request_changes'',''approve'') AND @approver=0 THROW 53303,''Approver access required.'',1;
  -- Search: every Author, so an Administrator+Writer can pick any profile. The
  -- name is the current Draft name (the Published name unless a rename is
  -- pending), or the Published name if the Draft name is blank.
  IF @Action=''search''
  BEGIN
   IF @admin=0 THROW 53303,''Administrator access required.'',1;
   IF @Page IS NULL SET @Page=1;
   IF @Page<1 OR @Page>10000 THROW 53300,''Invalid search page.'',1;
   SET @Query=LTRIM(RTRIM(ISNULL(@Query,N'''')));
   -- One page of 20; every row carries whether another page follows.
   WITH matches AS (
    SELECT p.Id AS id,n.Name AS displayName,
     CASE WHEN p.ActorId IS NULL THEN 1 ELSE 0 END AS guest,CASE WHEN p.ActorId=@actor THEN 1 ELSE 0 END AS own,
     d.Affiliation AS affiliation,ROW_NUMBER() OVER (ORDER BY n.Name,p.Id) AS position
     FROM dbo.Authors p LEFT JOIN dbo.AuthorProfileDrafts d ON d.AuthorId=p.Id
     LEFT JOIN dbo.AuthorProfileRevisions a ON a.AuthorId=p.Id AND a.Id=p.ApprovedProfileRevisionId
     CROSS APPLY (SELECT COALESCE(d.DisplayName,a.DisplayName,N'''') AS Name) n
     WHERE @Query=N'''' OR CHARINDEX(@Query,n.Name COLLATE Latin1_General_100_CI_AS)>0)
   SELECT id,displayName,guest,own,affiliation,
    -- Page 10000 is the last page served, so it never offers another.
    CASE WHEN @Page<10000 AND EXISTS(SELECT 1 FROM matches WHERE position>@Page*20) THEN 1 ELSE 0 END AS hasMore
    FROM matches WHERE position>(@Page-1)*20 AND position<=@Page*20 ORDER BY position;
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
    -- Authors.DisplayName is required, so it gets the first name, but it is
    -- never read or kept up to date and is not one of the names of the Author.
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
   -- Re-check the name: the claim trigger enforces it on every write, and this
   -- refuses a submit if another Author holds the name all the same.
   IF EXISTS(SELECT 1 FROM dbo.AuthorNames WHERE NameKey=dbo.AuthorNameKey(@DisplayName) COLLATE Latin1_General_100_CI_AS AND AuthorId<>@ProfileId)
    THROW 53310,''Another author already uses this name.'',1;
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
   SELECT @submittedRevision=s.RevisionId,@submitter=s.SubmittedByActorId,@number=v.RevisionNumber,@DisplayName=v.DisplayName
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
   -- Approval publishes the submitted name: re-check that no other Author holds it.
   IF @Action=''approve'' AND EXISTS(SELECT 1 FROM dbo.AuthorNames
    WHERE NameKey=dbo.AuthorNameKey(@DisplayName) COLLATE Latin1_General_100_CI_AS AND AuthorId<>@ProfileId)
    THROW 53310,''Another author already uses this name.'',1;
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
