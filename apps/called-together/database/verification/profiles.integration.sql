-- OPT-IN ONLY. Run on a dedicated, empty, migrated disposable database.
-- This fixture COMMITS fictional accounts/content so rejected operations can
-- roll back independently. Retain the database for inspection; never run live.
DECLARE @expected sysname=CONVERT(sysname,SESSION_CONTEXT(N'CalledTogetherVerificationDatabase'));
IF @expected IS NULL OR DB_NAME() COLLATE Latin1_General_100_BIN2<>@expected COLLATE Latin1_General_100_BIN2
 OR RIGHT(DB_NAME(),15)<>N'_migration_test' OR DB_NAME()=N'sqldb-called-together-dev'
 THROW 53400,'Select the exact dedicated disposable database.',1;
IF @@TRANCOUNT<>0 OR (@@OPTIONS & 2)=2 THROW 53400,'Use a clean autocommit session.',1;
IF EXISTS(SELECT 1 FROM dbo.AuthUsers) OR EXISTS(SELECT 1 FROM dbo.Authors) OR EXISTS(SELECT 1 FROM dbo.EditorialActors)
 THROW 53400,'Verification requires an empty account/editorial store.',1;
SET NOCOUNT ON;
DECLARE @now datetime2(3)=SYSUTCDATETIME(),@mask int=0;
DECLARE @people TABLE(mask int,id nvarchar(36),sessionId nvarchar(36));
BEGIN TRANSACTION;
WHILE @mask<8
BEGIN
 DECLARE @id nvarchar(36)=LOWER(CONVERT(nvarchar(36),NEWID())),@session nvarchar(36)=LOWER(CONVERT(nvarchar(36),NEWID()));
 INSERT @people VALUES(@mask,@id,@session);
 INSERT dbo.EditorialActors(Id,Issuer,Subject,DisplayName) VALUES(CONVERT(uniqueidentifier,@id),N'urn:called-together:users',@id,N'Fictional staff');
 INSERT dbo.AuthUsers(id,name,email,emailVerified,createdAt,updatedAt,actorId,activatedAt)
 VALUES(@id,N'Fictional staff',@id+N'@example.invalid',1,@now,@now,CONVERT(uniqueidentifier,@id),@now);
 INSERT dbo.AuthInvitations(Id,UserId,CreatedAt,ExpiresAt,AcceptedAt) VALUES(NEWID(),@id,@now,DATEADD(day,7,@now),@now);
 INSERT dbo.AuthSessions(id,userId,token,expiresAt,createdAt,updatedAt) VALUES(@session,@id,CONVERT(nvarchar(36),NEWID()),DATEADD(day,1,@now),@now,@now);
 IF (@mask & 1)=1 INSERT dbo.AuthRoleAssignments(UserId,Role) VALUES(@id,'Writer');
 IF (@mask & 2)=2 INSERT dbo.AuthRoleAssignments(UserId,Role) VALUES(@id,'Approver');
 IF (@mask & 4)=4 INSERT dbo.AuthRoleAssignments(UserId,Role) VALUES(@id,'Administrator');
 SET @mask+=1;
END;
COMMIT;
-- App ADR 0002: one autosaved draft per profile; submit snapshots it; approval publishes the snapshot.
DECLARE @owner nvarchar(36),@ownerSession nvarchar(36),@profile uniqueidentifier,@token binary(8),@stale binary(8),
 @first uniqueidentifier,@second uniqueidentifier,@third uniqueidentifier,@submission uniqueidentifier;
SELECT @owner=id,@ownerSession=sessionId FROM @people WHERE mask=1;
-- A first autosave creates the profile and its draft; nothing is public or kept as a revision.
EXEC dbo.AuthorProfileOperation @SessionId=@ownerSession,@Action='autosave',@DisplayName=N'  Approved pen name ',@Biography=N'Approved biography',@PhotoUrl=N'';
SELECT @profile=Id FROM dbo.Authors WHERE ActorId=CONVERT(uniqueidentifier,@owner);
SELECT @token=RowVersion FROM dbo.AuthorProfileDrafts WHERE AuthorId=@profile;
IF @token IS NULL OR EXISTS(SELECT 1 FROM dbo.AuthorProfileRevisions WHERE AuthorId=@profile)
 OR NOT EXISTS(SELECT 1 FROM dbo.AuthorProfileDrafts WHERE AuthorId=@profile AND DisplayName=N'Approved pen name' AND PhotoUrl IS NULL
  AND Status='editing' AND UpdatedByActorId=CONVERT(uniqueidentifier,@owner))
 OR EXISTS(SELECT 1 FROM dbo.ActivityEvents WHERE AuthorId=@profile)
 THROW 53401,'First autosave did not create exactly a trimmed draft without history or events.',1;
-- A second first-save (no profile, no token) cannot create a duplicate profile.
BEGIN TRY
 EXEC dbo.AuthorProfileOperation @SessionId=@ownerSession,@Action='autosave',@DisplayName=N'DUPLICATE';
 THROW 53402,'A tokenless autosave overwrote or duplicated the draft.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53309 THROW; END CATCH;
-- Publish through the real review flow: submit the draft, then an independent Approver approves.
DECLARE @approverSession nvarchar(36);
SELECT @approverSession=sessionId FROM @people WHERE mask=2;
EXEC dbo.AuthorProfileOperation @SessionId=@ownerSession,@Action='submit',@ProfileId=@profile,@ExpectedRowVersion=@token;
SELECT @submission=OpenProfileSubmissionId,@first=LatestProfileRevisionId FROM dbo.Authors WHERE Id=@profile;
IF @submission IS NULL OR EXISTS(SELECT 1 FROM dbo.Authors WHERE Id=@profile AND ApprovedProfileRevisionId IS NOT NULL)
 OR NOT EXISTS(SELECT 1 FROM dbo.AuthorProfileRevisions WHERE Id=@first AND DisplayName=N'Approved pen name' AND SavedByActorId=CONVERT(uniqueidentifier,@owner))
 OR NOT EXISTS(SELECT 1 FROM dbo.AuthorProfileDrafts WHERE AuthorId=@profile AND Status='submitted')
 THROW 53403,'Submit did not snapshot the draft into an open, unpublished submission.',1;
EXEC dbo.AuthorProfileOperation @SessionId=@approverSession,@Action='approve',@ProfileId=@profile,@SubmissionId=@submission,@ExpectedRevisionId=@first;
IF NOT EXISTS(SELECT 1 FROM dbo.Authors WHERE Id=@profile AND ApprovedProfileRevisionId=@first AND OpenProfileSubmissionId IS NULL)
 OR NOT EXISTS(SELECT 1 FROM dbo.AuthorProfileDrafts WHERE AuthorId=@profile AND Status='editing')
 OR EXISTS(SELECT 1 FROM dbo.AuthorProfileDraftContributors WHERE AuthorId=@profile)
 THROW 53404,'Approval did not publish the snapshot, reset the draft status and clear contributors.',1;
-- Submitting the unchanged draft again has nothing to submit.
SELECT @token=RowVersion FROM dbo.AuthorProfileDrafts WHERE AuthorId=@profile;
BEGIN TRY
 EXEC dbo.AuthorProfileOperation @SessionId=@ownerSession,@Action='submit',@ProfileId=@profile,@ExpectedRowVersion=@token;
 THROW 53405,'Unchanged draft submitted.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53300 THROW; END CATCH;
-- A capitalization-only correction is a change (binary comparison, as in the
-- editor). Rolled back so the counts below are unaffected.
BEGIN TRANSACTION;
EXEC dbo.AuthorProfileOperation @SessionId=@ownerSession,@Action='autosave',@ProfileId=@profile,@ExpectedRowVersion=@token,@DisplayName=N'Approved Pen Name',@Biography=N'Approved biography';
SELECT @token=RowVersion FROM dbo.AuthorProfileDrafts WHERE AuthorId=@profile;
EXEC dbo.AuthorProfileOperation @SessionId=@ownerSession,@Action='submit',@ProfileId=@profile,@ExpectedRowVersion=@token;
IF NOT EXISTS(SELECT 1 FROM dbo.Authors WHERE Id=@profile AND OpenProfileSubmissionId IS NOT NULL)
 THROW 53463,'A capitalization-only correction could not be submitted.',1;
ROLLBACK;
SELECT @token=RowVersion FROM dbo.AuthorProfileDrafts WHERE AuthorId=@profile;
DECLARE @article uniqueidentifier=NEWID(),@articleRevision uniqueidentifier=NEWID();
INSERT dbo.Articles(Id,PrimaryAuthorId,Language,Slug) VALUES(@article,@profile,'en','fictional-profile-verification');
INSERT dbo.ArticleRevisions(Id,ArticleId,RevisionNumber,Title,Summary,BodyJson,CreatedByActorId,Status,SubmittedByActorId,SubmittedAt)
 VALUES(@articleRevision,@article,1,N'Fictional article',N'Fictional summary',N'{"version":1,"format":"called-together.rich-text","content":{}}',CONVERT(uniqueidentifier,@owner),'approved',CONVERT(uniqueidentifier,@owner),SYSUTCDATETIME());
UPDATE dbo.Articles SET PublishedRevisionId=@articleRevision,FirstPublishedAt=SYSUTCDATETIME(),PublishedAt=SYSUTCDATETIME() WHERE Id=@article;
-- Draft edits stay private.
SET @stale=@token;
EXEC dbo.AuthorProfileOperation @SessionId=@ownerSession,@Action='autosave',@ProfileId=@profile,@ExpectedRowVersion=@token,@DisplayName=N'PRIVATE replacement',@Biography=N'PRIVATE biography';
SELECT @token=RowVersion FROM dbo.AuthorProfileDrafts WHERE AuthorId=@profile;
IF NOT EXISTS(SELECT 1 FROM dbo.PublicArticles WHERE ArticleId=@article AND AuthorDisplayName=N'Approved pen name' AND AuthorBiography=N'Approved biography')
 THROW 53406,'Draft leaked through anonymous attribution.',1;
BEGIN TRY
 EXEC dbo.AuthorProfileOperation @SessionId=@ownerSession,@Action='autosave',@ProfileId=@profile,@ExpectedRowVersion=@stale,@DisplayName=N'STALE';
 THROW 53407,'Stale autosave accepted.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53309 THROW; END CATCH;
IF NOT EXISTS(SELECT 1 FROM dbo.AuthorProfileDrafts WHERE AuthorId=@profile AND RowVersion=@token AND DisplayName=N'PRIVATE replacement')
 THROW 53408,'Stale autosave changed the draft.',1;
-- Full role matrix: own creation, cross-owner autosave and cross-owner read.
DECLARE @admins TABLE(id nvarchar(36));
SET @mask=0;
WHILE @mask<8
BEGIN
 SELECT @session=sessionId,@id=id FROM @people WHERE mask=@mask;
 IF (@mask & 1)=0
 BEGIN
  BEGIN TRY
   EXEC dbo.AuthorProfileOperation @SessionId=@session,@Action='autosave',@DisplayName=N'DENIED';
   THROW 53409,'Non-writer autosaved.',1;
  END TRY BEGIN CATCH IF ERROR_NUMBER()<>53303 THROW; END CATCH;
 END
 ELSE IF @mask<>1
 BEGIN
  -- Names are unique (#85), so each Writer's profile gets its own.
  DECLARE @newName nvarchar(200)=N'Private new profile '+CONVERT(nvarchar(1),@mask);
  EXEC dbo.AuthorProfileOperation @SessionId=@session,@Action='autosave',@DisplayName=@newName;
  IF NOT EXISTS(SELECT 1 FROM dbo.Authors p JOIN dbo.AuthorProfileDrafts d ON d.AuthorId=p.Id WHERE p.ActorId=CONVERT(uniqueidentifier,@id))
   THROW 53410,'Writer could not create own profile.',1;
 END;
 IF (@mask & 5)<>5 AND @mask<>1
 BEGIN
  BEGIN TRY
   EXEC dbo.AuthorProfileOperation @SessionId=@session,@Action='autosave',@ProfileId=@profile,@ExpectedRowVersion=@token,@DisplayName=N'CROSS OWNER';
   THROW 53411,'Cross-owner autosave accepted.',1;
  END TRY BEGIN CATCH IF ERROR_NUMBER()<>53303 THROW; END CATCH;
  BEGIN TRY
   EXEC dbo.AuthorProfileOperation @SessionId=@session,@Action='read',@ProfileId=@profile;
   THROW 53412,'Cross-owner draft disclosed.',1;
  END TRY BEGIN CATCH IF ERROR_NUMBER()<>53303 THROW; END CATCH;
 END;
 IF (@mask & 5)=5
 BEGIN
  -- Administrator+Writer may edit another's draft and becomes a contributor.
  EXEC dbo.AuthorProfileOperation @SessionId=@session,@Action='autosave',@ProfileId=@profile,@ExpectedRowVersion=@token,@DisplayName=N'Administrator writer replacement';
  SELECT @token=RowVersion FROM dbo.AuthorProfileDrafts WHERE AuthorId=@profile;
  IF NOT EXISTS(SELECT 1 FROM dbo.AuthorProfileDrafts WHERE AuthorId=@profile AND UpdatedByActorId=CONVERT(uniqueidentifier,@id))
   OR NOT EXISTS(SELECT 1 FROM dbo.AuthorProfileDraftContributors WHERE AuthorId=@profile AND ActorId=CONVERT(uniqueidentifier,@id))
   THROW 53413,'Administrator autosave attributed to the wrong actor.',1;
  INSERT @admins VALUES(@id);
 END;
 SET @mask+=1;
END;
IF NOT EXISTS(SELECT 1 FROM dbo.PublicArticles WHERE ArticleId=@article AND AuthorDisplayName=N'Approved pen name') THROW 53414,'Cross-owner autosave changed public attribution.',1;
-- Even an approved article must not expose a first, unapproved profile.
DECLARE @privateAuthor uniqueidentifier;
SELECT @privateAuthor=p.Id FROM dbo.Authors p JOIN @people u ON p.ActorId=CONVERT(uniqueidentifier,u.id) WHERE u.mask=3;
UPDATE dbo.Articles SET PrimaryAuthorId=@privateAuthor WHERE Id=@article;
IF EXISTS(SELECT 1 FROM dbo.PublicArticles WHERE ArticleId=@article) THROW 53415,'First unapproved profile disclosed through an article.',1;
UPDATE dbo.Articles SET PrimaryAuthorId=@profile WHERE Id=@article;
-- The legacy mutable columns are no longer an anonymous attribution source.
UPDATE dbo.Authors SET DisplayName=N'PRIVATE direct change',Biography=N'PRIVATE direct biography' WHERE Id=@profile;
IF NOT EXISTS(SELECT 1 FROM dbo.PublicArticles WHERE ArticleId=@article AND AuthorDisplayName=N'Approved pen name' AND AuthorBiography=N'Approved biography')
 THROW 53416,'Legacy author fields bypassed approved attribution.',1;
-- A persistence failure leaves the draft and its token unchanged.
EXEC sys.sp_executesql N'CREATE TRIGGER dbo.ProfileVerificationFailure ON dbo.AuthorProfileDrafts AFTER UPDATE AS BEGIN THROW 53420,''Deliberate disposable update failure.'',1; END';
BEGIN TRY
 EXEC dbo.AuthorProfileOperation @SessionId=@ownerSession,@Action='autosave',@ProfileId=@profile,@ExpectedRowVersion=@token,@DisplayName=N'FAILED SAVE';
 THROW 53421,'Deliberate persistence failure was ignored.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53420 THROW; END CATCH;
DROP TRIGGER dbo.ProfileVerificationFailure;
IF NOT EXISTS(SELECT 1 FROM dbo.AuthorProfileDrafts WHERE AuthorId=@profile AND RowVersion=@token AND DisplayName=N'Administrator writer replacement')
 THROW 53422,'Failed autosave changed the draft or its token.',1;
BEGIN TRY
 UPDATE dbo.AuthorProfileRevisions SET DisplayName=N'OVERWRITE' WHERE Id=@first;
 THROW 53423,'Approved snapshot was mutable.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53320 THROW; END CATCH;
-- Review loop: submit, request changes, edit, resubmit, withdraw by edit, resubmit, approve.
DECLARE @reviewSession nvarchar(36),@reviewMask int;
EXEC dbo.AuthorProfileOperation @SessionId=@ownerSession,@Action='autosave',@ProfileId=@profile,@ExpectedRowVersion=@token,@DisplayName=N'Second pen name',@Biography=N'Second biography';
SELECT @token=RowVersion FROM dbo.AuthorProfileDrafts WHERE AuthorId=@profile;
BEGIN TRY
 EXEC dbo.AuthorProfileOperation @SessionId=@ownerSession,@Action='submit',@ProfileId=@profile,@ExpectedRowVersion=@stale;
 THROW 53430,'Stale draft submitted.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53309 THROW; END CATCH;
BEGIN TRY
 EXEC dbo.AuthorProfileOperation @SessionId=@approverSession,@Action='submit',@ProfileId=@profile,@ExpectedRowVersion=@token;
 THROW 53431,'Non-writer submitted.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53303 THROW; END CATCH;
EXEC dbo.AuthorProfileOperation @SessionId=@ownerSession,@Action='submit',@ProfileId=@profile,@ExpectedRowVersion=@token;
SELECT @submission=OpenProfileSubmissionId,@second=LatestProfileRevisionId FROM dbo.Authors WHERE Id=@profile;
SELECT @token=RowVersion FROM dbo.AuthorProfileDrafts WHERE AuthorId=@profile;
IF NOT EXISTS(SELECT 1 FROM dbo.AuthorProfileSubmissions s JOIN dbo.AuthorProfileRevisions v ON v.Id=s.RevisionId
  WHERE s.Id=@submission AND s.RevisionId=@second AND s.SubmittedByActorId=CONVERT(uniqueidentifier,@owner) AND v.DisplayName=N'Second pen name')
 OR (SELECT COUNT(*) FROM dbo.AuthorProfileSubmissionContributors WHERE SubmissionId=@submission)<>(SELECT COUNT(*) FROM @admins)+1
 THROW 53432,'Submission did not record the snapshot, the submitter and every contributor.',1;
BEGIN TRY
 EXEC dbo.AuthorProfileOperation @SessionId=@ownerSession,@Action='submit',@ProfileId=@profile,@ExpectedRowVersion=@token;
 THROW 53433,'Second open submission accepted.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53309 THROW; END CATCH;
-- Only Approvers review; reading for review is not a writer operation.
SET @reviewMask=0;
WHILE @reviewMask<8
BEGIN
 SELECT @reviewSession=sessionId FROM @people WHERE mask=@reviewMask;
 IF (@reviewMask & 2)=0
 BEGIN
  BEGIN TRY
   EXEC dbo.AuthorProfileOperation @SessionId=@reviewSession,@Action='approve',@ProfileId=@profile,@SubmissionId=@submission,@ExpectedRevisionId=@second;
   THROW 53434,'Non-Approver approved.',1;
  END TRY BEGIN CATCH IF ERROR_NUMBER()<>53303 THROW; END CATCH;
  BEGIN TRY
   EXEC dbo.AuthorProfileOperation @SessionId=@reviewSession,@Action='review_read',@ProfileId=@profile;
   THROW 53435,'Non-Approver read a submission for review.',1;
  END TRY BEGIN CATCH IF ERROR_NUMBER()<>53303 THROW; END CATCH;
 END;
 SET @reviewMask+=1;
END;
BEGIN TRY
 EXEC dbo.AuthorProfileOperation @SessionId=@approverSession,@Action='approve',@ProfileId=@profile,@SubmissionId=@submission,@ExpectedRevisionId=@first;
 THROW 53436,'Approval of a snapshot other than the submitted one accepted.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53309 THROW; END CATCH;
BEGIN TRY
 EXEC dbo.AuthorProfileOperation @SessionId=@approverSession,@Action='request_changes',@ProfileId=@profile,@SubmissionId=@submission,@ExpectedRevisionId=@second,@Feedback=N'  ';
 THROW 53437,'Changes requested without feedback.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53300 THROW; END CATCH;
EXEC dbo.AuthorProfileOperation @SessionId=@approverSession,@Action='request_changes',@ProfileId=@profile,@SubmissionId=@submission,@ExpectedRevisionId=@second,@Feedback=N'Fictional feedback';
IF NOT EXISTS(SELECT 1 FROM dbo.AuthorProfileReviewDecisions WHERE SubmissionId=@submission AND Decision='changes_requested' AND Feedback=N'Fictional feedback' AND SelfReview=0)
 OR NOT EXISTS(SELECT 1 FROM dbo.Authors WHERE Id=@profile AND OpenProfileSubmissionId IS NULL AND ApprovedProfileRevisionId=@first)
 OR NOT EXISTS(SELECT 1 FROM dbo.AuthorProfileDrafts WHERE AuthorId=@profile AND Status='changes_requested')
 OR NOT EXISTS(SELECT 1 FROM dbo.PublicArticles WHERE ArticleId=@article AND AuthorDisplayName=N'Approved pen name')
 THROW 53438,'Requesting changes did not close the submission, mark the draft, or keep public attribution.',1;
BEGIN TRY
 EXEC dbo.AuthorProfileOperation @SessionId=@approverSession,@Action='approve',@ProfileId=@profile,@SubmissionId=@submission,@ExpectedRevisionId=@second;
 THROW 53439,'Decided submission decided again.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53309 THROW; END CATCH;
-- The next edit returns the draft to editing; then resubmit.
SELECT @token=RowVersion FROM dbo.AuthorProfileDrafts WHERE AuthorId=@profile;
EXEC dbo.AuthorProfileOperation @SessionId=@ownerSession,@Action='autosave',@ProfileId=@profile,@ExpectedRowVersion=@token,@DisplayName=N'Withdrawn pen name',@Biography=N'Withdrawn biography';
IF NOT EXISTS(SELECT 1 FROM dbo.AuthorProfileDrafts WHERE AuthorId=@profile AND Status='editing')
 THROW 53440,'Editing after changes requested did not return the draft to editing.',1;
SELECT @token=RowVersion FROM dbo.AuthorProfileDrafts WHERE AuthorId=@profile;
EXEC dbo.AuthorProfileOperation @SessionId=@ownerSession,@Action='submit',@ProfileId=@profile,@ExpectedRowVersion=@token;
SELECT @submission=OpenProfileSubmissionId,@third=LatestProfileRevisionId FROM dbo.Authors WHERE Id=@profile;
-- An edit while awaiting review withdraws the submission, atomically, with an event.
SELECT @token=RowVersion FROM dbo.AuthorProfileDrafts WHERE AuthorId=@profile;
EXEC dbo.AuthorProfileOperation @SessionId=@ownerSession,@Action='autosave',@ProfileId=@profile,@ExpectedRowVersion=@token,@DisplayName=N'Resubmitted pen name',@Biography=N'Resubmitted biography';
IF NOT EXISTS(SELECT 1 FROM dbo.AuthorProfileSubmissionWithdrawals WHERE SubmissionId=@submission AND Reason='edited' AND WithdrawnByActorId=CONVERT(uniqueidentifier,@owner))
 OR NOT EXISTS(SELECT 1 FROM dbo.ActivityEvents WHERE AuthorId=@profile AND ProfileRevisionId=@third AND EventType='profile_withdrawn' AND ActingAccountId=@owner)
 OR NOT EXISTS(SELECT 1 FROM dbo.Authors WHERE Id=@profile AND OpenProfileSubmissionId IS NULL AND ApprovedProfileRevisionId=@first)
 OR NOT EXISTS(SELECT 1 FROM dbo.AuthorProfileDrafts WHERE AuthorId=@profile AND Status='editing')
 THROW 53441,'Editing during review did not withdraw the submission.',1;
BEGIN TRY
 EXEC dbo.AuthorProfileOperation @SessionId=@approverSession,@Action='approve',@ProfileId=@profile,@SubmissionId=@submission,@ExpectedRevisionId=@third;
 THROW 53442,'Withdrawn submission approved.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53309 THROW; END CATCH;
-- A withdrawn snapshot is not an approved version and cannot be copied.
SELECT @token=RowVersion FROM dbo.AuthorProfileDrafts WHERE AuthorId=@profile;
BEGIN TRY
 EXEC dbo.AuthorProfileOperation @SessionId=@ownerSession,@Action='copy_to_draft',@ProfileId=@profile,@RevisionId=@third,@ExpectedRowVersion=@token;
 THROW 53443,'Unapproved snapshot copied into the draft.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53309 THROW; END CATCH;
EXEC dbo.AuthorProfileOperation @SessionId=@ownerSession,@Action='submit',@ProfileId=@profile,@ExpectedRowVersion=@token;
SELECT @submission=OpenProfileSubmissionId,@third=LatestProfileRevisionId FROM dbo.Authors WHERE Id=@profile;
-- Approval and its activity event commit together, or not at all.
EXEC sys.sp_executesql N'CREATE TRIGGER dbo.ProfileVerificationApprovalFailure ON dbo.ActivityEvents AFTER INSERT AS
 IF EXISTS(SELECT 1 FROM inserted WHERE EventType=''profile_approved'') THROW 53420,''Deliberate disposable insert failure.'',1;';
BEGIN TRY
 EXEC dbo.AuthorProfileOperation @SessionId=@approverSession,@Action='approve',@ProfileId=@profile,@SubmissionId=@submission,@ExpectedRevisionId=@third;
 THROW 53444,'Deliberate approval failure was ignored.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53420 THROW; END CATCH;
DROP TRIGGER dbo.ProfileVerificationApprovalFailure;
IF EXISTS(SELECT 1 FROM dbo.AuthorProfileReviewDecisions WHERE SubmissionId=@submission)
 OR NOT EXISTS(SELECT 1 FROM dbo.Authors WHERE Id=@profile AND OpenProfileSubmissionId=@submission AND ApprovedProfileRevisionId=@first)
 OR NOT EXISTS(SELECT 1 FROM dbo.AuthorProfileDrafts WHERE AuthorId=@profile AND Status='submitted')
 OR NOT EXISTS(SELECT 1 FROM dbo.PublicArticles WHERE ArticleId=@article AND AuthorDisplayName=N'Approved pen name')
 THROW 53445,'Failed approval left a partial decision or exposed the submission.',1;
-- A revoked Approver role is rechecked live.
DECLARE @approver nvarchar(36)=(SELECT id FROM @people WHERE mask=2);
DELETE dbo.AuthRoleAssignments WHERE UserId=@approver AND Role='Approver';
BEGIN TRY
 EXEC dbo.AuthorProfileOperation @SessionId=@approverSession,@Action='approve',@ProfileId=@profile,@SubmissionId=@submission,@ExpectedRevisionId=@third;
 THROW 53446,'Revoked Approver approved.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53303 THROW; END CATCH;
INSERT dbo.AuthRoleAssignments(UserId,Role) VALUES(@approver,'Approver');
-- A contributor who is no longer an Administrator may not approve work they shaped.
DECLARE @contributor nvarchar(36)=(SELECT id FROM @people WHERE mask=7),@contributorSession nvarchar(36)=(SELECT sessionId FROM @people WHERE mask=7);
DELETE dbo.AuthRoleAssignments WHERE UserId=@contributor AND Role='Administrator';
BEGIN TRY
 EXEC dbo.AuthorProfileOperation @SessionId=@contributorSession,@Action='approve',@ProfileId=@profile,@SubmissionId=@submission,@ExpectedRevisionId=@third;
 THROW 53447,'A draft contributor approved without the self-approval exception.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53303 THROW; END CATCH;
INSERT dbo.AuthRoleAssignments(UserId,Role) VALUES(@contributor,'Administrator');
EXEC dbo.AuthorProfileOperation @SessionId=@approverSession,@Action='approve',@ProfileId=@profile,@SubmissionId=@submission,@ExpectedRevisionId=@third,@Feedback=N'Fictional approval note';
IF NOT EXISTS(SELECT 1 FROM dbo.PublicArticles WHERE ArticleId=@article AND AuthorDisplayName=N'Resubmitted pen name' AND AuthorBiography=N'Resubmitted biography')
 OR NOT EXISTS(SELECT 1 FROM dbo.Authors WHERE Id=@profile AND ApprovedProfileRevisionId=@third AND OpenProfileSubmissionId IS NULL)
 OR NOT EXISTS(SELECT 1 FROM dbo.AuthorProfileDrafts WHERE AuthorId=@profile AND Status='editing' AND DisplayName=N'Resubmitted pen name')
 OR EXISTS(SELECT 1 FROM dbo.AuthorProfileDraftContributors WHERE AuthorId=@profile)
 THROW 53448,'Approval did not publish exactly the submitted snapshot.',1;
-- Copy into draft: an approved version replaces the draft's content, with an event.
SELECT @token=RowVersion FROM dbo.AuthorProfileDrafts WHERE AuthorId=@profile;
EXEC dbo.AuthorProfileOperation @SessionId=@ownerSession,@Action='copy_to_draft',@ProfileId=@profile,@RevisionId=@first,@ExpectedRowVersion=@token;
IF NOT EXISTS(SELECT 1 FROM dbo.AuthorProfileDrafts WHERE AuthorId=@profile AND Status='editing' AND DisplayName=N'Approved pen name' AND Biography=N'Approved biography')
 OR NOT EXISTS(SELECT 1 FROM dbo.ActivityEvents WHERE AuthorId=@profile AND ProfileRevisionId=@first AND EventType='profile_copied_to_draft' AND ActingAccountId=@owner)
 OR NOT EXISTS(SELECT 1 FROM dbo.PublicArticles WHERE ArticleId=@article AND AuthorDisplayName=N'Resubmitted pen name')
 THROW 53449,'Copy into draft did not replace the draft privately with an event.',1;
-- Self-approval: a Writer+Approver may not review their own profile; an
-- Administrator+Writer+Approver may, and the approval is recorded as such.
SET @reviewMask=3;
WHILE @reviewMask<=7
BEGIN
 DECLARE @selfProfile uniqueidentifier,@selfHead uniqueidentifier;
 SELECT @reviewSession=u.sessionId,@selfProfile=p.Id,@token=d.RowVersion
  FROM @people u JOIN dbo.Authors p ON p.ActorId=CONVERT(uniqueidentifier,u.id) JOIN dbo.AuthorProfileDrafts d ON d.AuthorId=p.Id WHERE u.mask=@reviewMask;
 EXEC dbo.AuthorProfileOperation @SessionId=@reviewSession,@Action='submit',@ProfileId=@selfProfile,@ExpectedRowVersion=@token;
 SELECT @submission=OpenProfileSubmissionId,@selfHead=LatestProfileRevisionId FROM dbo.Authors WHERE Id=@selfProfile;
 IF @reviewMask=3
 BEGIN
  BEGIN TRY
   EXEC dbo.AuthorProfileOperation @SessionId=@reviewSession,@Action='approve',@ProfileId=@selfProfile,@SubmissionId=@submission,@ExpectedRevisionId=@selfHead;
   THROW 53450,'Writer+Approver approved their own profile.',1;
  END TRY BEGIN CATCH IF ERROR_NUMBER()<>53303 THROW; END CATCH;
  BEGIN TRY
   EXEC dbo.AuthorProfileOperation @SessionId=@reviewSession,@Action='request_changes',@ProfileId=@selfProfile,@SubmissionId=@submission,@ExpectedRevisionId=@selfHead,@Feedback=N'Self';
   THROW 53451,'Writer+Approver reviewed their own profile.',1;
  END TRY BEGIN CATCH IF ERROR_NUMBER()<>53303 THROW; END CATCH;
  EXEC dbo.AuthorProfileOperation @SessionId=@approverSession,@Action='approve',@ProfileId=@selfProfile,@SubmissionId=@submission,@ExpectedRevisionId=@selfHead;
  IF NOT EXISTS(SELECT 1 FROM dbo.AuthorProfileReviewDecisions WHERE SubmissionId=@submission AND SelfReview=0)
   THROW 53452,'Independent approval was flagged as self-approval.',1;
 END
 ELSE
 BEGIN
  EXEC dbo.AuthorProfileOperation @SessionId=@reviewSession,@Action='approve',@ProfileId=@selfProfile,@SubmissionId=@submission,@ExpectedRevisionId=@selfHead;
  IF NOT EXISTS(SELECT 1 FROM dbo.AuthorProfileReviewDecisions WHERE SubmissionId=@submission AND Decision='approved' AND SelfReview=1)
   OR NOT EXISTS(SELECT 1 FROM dbo.ActivityEvents WHERE AuthorId=@selfProfile AND ProfileRevisionId=@selfHead AND EventType='profile_approved' AND Reason='self_approval')
   THROW 53453,'Self-approval was not recorded.',1;
 END;
 SET @reviewMask+=4;
END;
-- History: snapshots, submissions, decisions, withdrawals and events, all retained.
IF (SELECT COUNT(*) FROM dbo.AuthorProfileRevisions WHERE AuthorId=@profile)<>(SELECT COUNT(*) FROM dbo.AuthorProfileSubmissions WHERE AuthorId=@profile)
 OR (SELECT COUNT(*) FROM dbo.AuthorProfileSubmissions WHERE AuthorId=@profile)<>4
 OR (SELECT COUNT(*) FROM dbo.AuthorProfileReviewDecisions d JOIN dbo.AuthorProfileSubmissions s ON s.Id=d.SubmissionId WHERE s.AuthorId=@profile)<>3
 OR (SELECT COUNT(*) FROM dbo.AuthorProfileSubmissionWithdrawals WHERE AuthorId=@profile)<>1
 OR (SELECT COUNT(*) FROM dbo.ActivityEvents WHERE AuthorId=@profile AND ActorKind='account' AND ActingAccountId IS NOT NULL)<>4+3+1+1
 OR NOT EXISTS(SELECT 1 FROM dbo.ActivityEvents WHERE AuthorId=@profile AND ProfileRevisionId=@second AND EventType='profile_changes_requested' AND ActingAccountId=@approver)
 THROW 53454,'Profile history is incomplete.',1;
BEGIN TRY
 UPDATE dbo.AuthorProfileReviewDecisions SET Feedback=N'OVERWRITE';
 THROW 53455,'Review decision was mutable.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53320 THROW; END CATCH;
BEGIN TRY
 DELETE dbo.AuthorProfileSubmissions;
 THROW 53456,'Submission was deletable.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53320 THROW; END CATCH;
BEGIN TRY
 DELETE dbo.AuthorProfileSubmissionWithdrawals;
 THROW 53457,'Withdrawal was deletable.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53320 THROW; END CATCH;
BEGIN TRY
 DELETE dbo.AuthorProfileSubmissionContributors;
 THROW 53458,'Submission contributors were deletable.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53320 THROW; END CATCH;
-- #84 author picker: paged "contains" search over current Draft names, for
-- Administrator+Writer only. Guest Authors have no owning Account. The stale
-- Authors.DisplayName copy is not searched.
DECLARE @guest uniqueidentifier=NEWID(),@n int=1,@paging uniqueidentifier,@adminSession nvarchar(36),@adminId nvarchar(36);
INSERT dbo.Authors(Id,Slug,DisplayName,ActorId) VALUES(@guest,LOWER(CONVERT(varchar(36),@guest)),N'Stale guest copy',NULL);
INSERT dbo.AuthorProfileDrafts(AuthorId,DisplayName,Affiliation,Status) VALUES(@guest,N'Guest Zeta',N'Fictional college','editing');
-- A Draft whose name was blanked: the stale copy still must not be searched.
DECLARE @unnamed uniqueidentifier=NEWID();
INSERT dbo.Authors(Id,Slug,DisplayName,ActorId) VALUES(@unnamed,LOWER(CONVERT(varchar(36),@unnamed)),N'Stale unnamed copy',NULL);
INSERT dbo.AuthorProfileDrafts(AuthorId,Status) VALUES(@unnamed,'editing');
WHILE @n<=25
BEGIN
 SET @paging=NEWID();
 INSERT dbo.Authors(Id,Slug,DisplayName,ActorId) VALUES(@paging,LOWER(CONVERT(varchar(36),@paging)),N'Paging author',NULL);
 INSERT dbo.AuthorProfileDrafts(AuthorId,DisplayName,Status) VALUES(@paging,N'Paging author '+RIGHT(N'0'+CONVERT(nvarchar(2),@n),2),'editing');
 SET @n+=1;
END;
SELECT @adminSession=sessionId,@adminId=id FROM @people WHERE mask=5;
DECLARE @found TABLE(id uniqueidentifier,displayName nvarchar(200),guest bit,own bit,affiliation nvarchar(300),hasMore bit);
-- Twenty per page, each row flagging whether another page exists; "contains", ignoring case.
INSERT @found EXEC dbo.AuthorProfileOperation @SessionId=@adminSession,@Action='search',@Query=N'AGING AUTHOR',@Page=1;
IF (SELECT COUNT(*) FROM @found)<>20 OR (SELECT MIN(displayName) FROM @found)<>N'Paging author 01' OR (SELECT MAX(displayName) FROM @found)<>N'Paging author 20'
 OR EXISTS(SELECT 1 FROM @found WHERE guest<>1 OR own<>0 OR hasMore<>1)
 THROW 53464,'Search page 1 did not return 20 Guest matches in name order, flagged as having more.',1;
DELETE @found;
INSERT @found EXEC dbo.AuthorProfileOperation @SessionId=@adminSession,@Action='search',@Query=N'aging author',@Page=2;
IF (SELECT COUNT(*) FROM @found)<>5 OR (SELECT MIN(displayName) FROM @found)<>N'Paging author 21' OR (SELECT MAX(displayName) FROM @found)<>N'Paging author 25'
 OR EXISTS(SELECT 1 FROM @found WHERE hasMore<>0)
 THROW 53465,'Search page 2 did not continue where page 1 ended.',1;
DELETE @found;
INSERT @found EXEC dbo.AuthorProfileOperation @SessionId=@adminSession,@Action='search',@Query=N'zeta';
IF (SELECT COUNT(*) FROM @found)<>1
 OR NOT EXISTS(SELECT 1 FROM @found WHERE id=@guest AND displayName=N'Guest Zeta' AND guest=1 AND own=0 AND affiliation=N'Fictional college')
 THROW 53466,'Search did not return the Guest Author with its flags and affiliation.',1;
DELETE @found;
INSERT @found EXEC dbo.AuthorProfileOperation @SessionId=@adminSession,@Action='search',@Query=N'stale';
IF EXISTS(SELECT 1 FROM @found) THROW 53467,'Search matched the stale Authors name copy.',1;
INSERT @found EXEC dbo.AuthorProfileOperation @SessionId=@adminSession,@Action='search',@Query=N'Private new';
IF (SELECT COUNT(*) FROM @found WHERE own=1)<>1 OR (SELECT COUNT(*) FROM @found WHERE guest=1)<>0
 OR NOT EXISTS(SELECT 1 FROM @found f JOIN dbo.Authors p ON p.Id=f.id WHERE f.own=1 AND p.ActorId=CONVERT(uniqueidentifier,@adminId))
 THROW 53468,'Search did not flag exactly the caller''s own profile.',1;
DELETE @found;
-- No text: the first page of every Author in name order.
INSERT @found EXEC dbo.AuthorProfileOperation @SessionId=@adminSession,@Action='search',@Query=NULL;
-- A blank name sorts first; the next is the first named Author.
IF (SELECT COUNT(*) FROM @found)<>20 OR EXISTS(SELECT 1 FROM @found WHERE hasMore<>1) OR NOT EXISTS(SELECT 1 FROM @found WHERE id=@unnamed AND displayName=N'')
 OR (SELECT MIN(displayName) FROM @found WHERE displayName<>N'')<>N'Approved pen name'
 THROW 53469,'An empty search did not return the first page of all Authors.',1;
DELETE @found;
BEGIN TRY
 EXEC dbo.AuthorProfileOperation @SessionId=@adminSession,@Action='search',@Page=10001;
 THROW 53470,'Out-of-range search page accepted.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53300 THROW; END CATCH;
-- Only Administrator+Writer may search.
SET @mask=0;
WHILE @mask<8
BEGIN
 SELECT @session=sessionId FROM @people WHERE mask=@mask;
 IF (@mask & 5)<>5
 BEGIN
  BEGIN TRY
   EXEC dbo.AuthorProfileOperation @SessionId=@session,@Action='search',@Query=N'zeta';
   THROW 53471,'Search allowed without Administrator+Writer.',1;
  END TRY BEGIN CATCH IF ERROR_NUMBER()<>53303 THROW; END CATCH;
 END;
 SET @mask+=1;
END;
-- 0016 removed the unpaged list action that 0015 kept for the rollout.
BEGIN TRY
 EXEC dbo.AuthorProfileOperation @SessionId=@ownerSession,@Action='list';
 THROW 53472,'The removed list action was accepted.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53300 THROW; END CATCH;
-- #85, ADR 0003: unique Author names. Here @profile (mask 1) has the Draft name
-- "Approved pen name" and the Published name "Resubmitted pen name": a pending
-- rename. Mask 5 has an unpublished Draft, "Private new profile 5".
DECLARE @named uniqueidentifier,@namedToken binary(8),@namedSubmission uniqueidentifier,@namedRevision uniqueidentifier;
SELECT @named=p.Id,@namedToken=d.RowVersion FROM dbo.Authors p JOIN dbo.AuthorProfileDrafts d ON d.AuthorId=p.Id
 WHERE p.ActorId=CONVERT(uniqueidentifier,@adminId);
-- Case, spacing, tabs and the old Published name of a pending rename are all taken.
DECLARE @taken TABLE(name nvarchar(200));
INSERT @taken VALUES(N'  approved   PEN NAME '),(N'Approved'+NCHAR(9)+N'pen'+NCHAR(160)+N'name'),(N'resubmitted pen name');
DECLARE @takenName nvarchar(200);
DECLARE taken CURSOR LOCAL FAST_FORWARD FOR SELECT name FROM @taken;
OPEN taken;
FETCH NEXT FROM taken INTO @takenName;
WHILE @@FETCH_STATUS=0
BEGIN
 BEGIN TRY
  EXEC dbo.AuthorProfileOperation @SessionId=@adminSession,@Action='autosave',@ProfileId=@named,@ExpectedRowVersion=@namedToken,
   @DisplayName=@takenName,@Biography=N'Refused with the name';
  THROW 53473,'A taken Author name was saved.',1;
 END TRY BEGIN CATCH IF ERROR_NUMBER()<>53310 THROW; END CATCH;
 FETCH NEXT FROM taken INTO @takenName;
END;
CLOSE taken; DEALLOCATE taken;
IF NOT EXISTS(SELECT 1 FROM dbo.AuthorProfileDrafts WHERE AuthorId=@named AND RowVersion=@namedToken
  AND DisplayName=N'Private new profile 5' AND Biography IS NULL)
 THROW 53474,'A refused name changed the draft or its token.',1;
-- An accent makes a different name.
EXEC dbo.AuthorProfileOperation @SessionId=@adminSession,@Action='autosave',@ProfileId=@named,@ExpectedRowVersion=@namedToken,@DisplayName=N'Ápproved pen name';
SELECT @namedToken=RowVersion FROM dbo.AuthorProfileDrafts WHERE AuthorId=@named;
IF NOT EXISTS(SELECT 1 FROM dbo.AuthorNames WHERE AuthorId=@named AND NameKey COLLATE Latin1_General_100_BIN2=N'Ápproved pen name')
 THROW 53475,'A name differing by an accent was refused.',1;
SELECT @token=RowVersion FROM dbo.AuthorProfileDrafts WHERE AuthorId=@profile;
-- An Author's own Draft and Published names may match: renaming back to the
-- Published name ends the pending rename and frees the Draft name.
EXEC dbo.AuthorProfileOperation @SessionId=@ownerSession,@Action='autosave',@ProfileId=@profile,@ExpectedRowVersion=@token,@DisplayName=N'RESUBMITTED pen name';
SELECT @token=RowVersion FROM dbo.AuthorProfileDrafts WHERE AuthorId=@profile;
IF (SELECT COUNT(*) FROM dbo.AuthorNames WHERE AuthorId=@profile)<>1
 THROW 53476,'An Author''s matching Draft and Published names were not one name.',1;
EXEC dbo.AuthorProfileOperation @SessionId=@adminSession,@Action='autosave',@ProfileId=@named,@ExpectedRowVersion=@namedToken,@DisplayName=N'Approved pen name';
SELECT @namedToken=RowVersion FROM dbo.AuthorProfileDrafts WHERE AuthorId=@named;
-- A copy into the draft is refused when its name is now taken, changing
-- nothing. (@first was published as "Approved pen name".)
BEGIN TRY
 EXEC dbo.AuthorProfileOperation @SessionId=@ownerSession,@Action='copy_to_draft',@ProfileId=@profile,@RevisionId=@first,@ExpectedRowVersion=@token;
 THROW 53477,'A copy into the draft took a taken name.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53310 THROW; END CATCH;
IF NOT EXISTS(SELECT 1 FROM dbo.AuthorProfileDrafts WHERE AuthorId=@profile AND RowVersion=@token AND DisplayName=N'RESUBMITTED pen name')
 THROW 53478,'A refused copy changed the draft.',1;
-- Submit and approval re-check the name. The triggers keep dbo.AuthorNames
-- right, so a lost race is staged by handing the claim to another Author
-- directly, inside a transaction the refusal rolls back.
BEGIN TRANSACTION;
UPDATE dbo.AuthorNames SET AuthorId=@profile WHERE AuthorId=@named;
BEGIN TRY
 EXEC dbo.AuthorProfileOperation @SessionId=@adminSession,@Action='submit',@ProfileId=@named,@ExpectedRowVersion=@namedToken;
 THROW 53479,'Submit did not re-check the name.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53310 THROW; END CATCH;
IF @@TRANCOUNT>0 ROLLBACK;
IF EXISTS(SELECT 1 FROM dbo.AuthorProfileSubmissions WHERE AuthorId=@named)
 OR NOT EXISTS(SELECT 1 FROM dbo.AuthorNames WHERE AuthorId=@named AND NameKey=N'approved pen name')
 THROW 53480,'A refused submit left a submission or changed the names.',1;
EXEC dbo.AuthorProfileOperation @SessionId=@adminSession,@Action='submit',@ProfileId=@named,@ExpectedRowVersion=@namedToken;
SELECT @namedSubmission=OpenProfileSubmissionId,@namedRevision=LatestProfileRevisionId FROM dbo.Authors WHERE Id=@named;
BEGIN TRANSACTION;
UPDATE dbo.AuthorNames SET AuthorId=@profile WHERE AuthorId=@named;
BEGIN TRY
 EXEC dbo.AuthorProfileOperation @SessionId=@approverSession,@Action='approve',@ProfileId=@named,@SubmissionId=@namedSubmission,@ExpectedRevisionId=@namedRevision;
 THROW 53481,'Approval did not re-check the name.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53310 THROW; END CATCH;
IF @@TRANCOUNT>0 ROLLBACK;
IF EXISTS(SELECT 1 FROM dbo.AuthorProfileReviewDecisions WHERE SubmissionId=@namedSubmission)
 OR NOT EXISTS(SELECT 1 FROM dbo.Authors WHERE Id=@named AND OpenProfileSubmissionId=@namedSubmission AND ApprovedProfileRevisionId IS NULL)
 THROW 53482,'A refused approval recorded a decision or published the name.',1;
EXEC dbo.AuthorProfileOperation @SessionId=@approverSession,@Action='approve',@ProfileId=@named,@SubmissionId=@namedSubmission,@ExpectedRevisionId=@namedRevision;
IF NOT EXISTS(SELECT 1 FROM dbo.Authors WHERE Id=@named AND ApprovedProfileRevisionId=@namedRevision)
 THROW 53483,'A free name was not approved.',1;
-- A refused autosave while a rename awaits review withdraws nothing: the
-- submission, its status and the draft token all stay as they were.
SELECT @namedToken=RowVersion FROM dbo.AuthorProfileDrafts WHERE AuthorId=@named;
EXEC dbo.AuthorProfileOperation @SessionId=@adminSession,@Action='autosave',@ProfileId=@named,@ExpectedRowVersion=@namedToken,@DisplayName=N'Named rename';
SELECT @namedToken=RowVersion FROM dbo.AuthorProfileDrafts WHERE AuthorId=@named;
EXEC dbo.AuthorProfileOperation @SessionId=@adminSession,@Action='submit',@ProfileId=@named,@ExpectedRowVersion=@namedToken;
SELECT @namedSubmission=OpenProfileSubmissionId FROM dbo.Authors WHERE Id=@named;
SELECT @namedToken=RowVersion FROM dbo.AuthorProfileDrafts WHERE AuthorId=@named;
BEGIN TRY
 EXEC dbo.AuthorProfileOperation @SessionId=@adminSession,@Action='autosave',@ProfileId=@named,@ExpectedRowVersion=@namedToken,@DisplayName=N'Resubmitted pen name';
 THROW 53487,'A taken name was saved during review.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53310 THROW; END CATCH;
IF @namedSubmission IS NULL
 OR NOT EXISTS(SELECT 1 FROM dbo.Authors WHERE Id=@named AND OpenProfileSubmissionId=@namedSubmission)
 OR EXISTS(SELECT 1 FROM dbo.AuthorProfileSubmissionWithdrawals WHERE SubmissionId=@namedSubmission)
 OR NOT EXISTS(SELECT 1 FROM dbo.AuthorProfileDrafts WHERE AuthorId=@named AND Status='submitted' AND RowVersion=@namedToken AND DisplayName=N'Named rename')
 THROW 53488,'A refused autosave withdrew the submission or changed the draft.',1;
-- The triggers kept dbo.AuthorNames equal to a full rebuild through every write above.
-- (Compared as keys: either spelling of an Author's two matching names may be kept.)
DECLARE @kept TABLE(NameKey nvarchar(200) COLLATE Latin1_General_100_CI_AS,AuthorId uniqueidentifier);
INSERT @kept SELECT NameKey,AuthorId FROM dbo.AuthorNames;
BEGIN TRANSACTION;
EXEC dbo.RebuildAuthorNames;
IF EXISTS(SELECT NameKey,AuthorId FROM @kept EXCEPT SELECT NameKey,AuthorId FROM dbo.AuthorNames)
 OR EXISTS(SELECT NameKey,AuthorId FROM dbo.AuthorNames EXCEPT SELECT NameKey,AuthorId FROM @kept)
 THROW 53484,'The name triggers and a rebuild disagree.',1;
ROLLBACK;
-- An Author can still be removed (as in a demo reset): its names go with it.
BEGIN TRANSACTION;
DELETE dbo.AuthorProfileDrafts WHERE AuthorId=@guest;
DELETE dbo.Authors WHERE Id=@guest;
IF EXISTS(SELECT 1 FROM dbo.AuthorNames WHERE AuthorId=@guest)
 THROW 53489,'A removed Author kept its names.',1;
ROLLBACK;
-- The migration's duplicate guard: with a clash written past the trigger, the
-- rebuild stops with 53311 naming both Authors and changes nothing.
BEGIN TRANSACTION;
DISABLE TRIGGER dbo.AuthorProfileDrafts_Names ON dbo.AuthorProfileDrafts;
UPDATE dbo.AuthorProfileDrafts SET DisplayName=N'GUEST  zeta' WHERE AuthorId=@paging;
ENABLE TRIGGER dbo.AuthorProfileDrafts_Names ON dbo.AuthorProfileDrafts;
BEGIN TRY
 EXEC dbo.RebuildAuthorNames;
 THROW 53485,'The duplicate guard allowed clashing names.',1;
END TRY BEGIN CATCH
 IF ERROR_NUMBER()<>53311 OR ERROR_MESSAGE() NOT LIKE N'%'+LOWER(CONVERT(nvarchar(36),@guest))+N'%'
  OR ERROR_MESSAGE() NOT LIKE N'%'+LOWER(CONVERT(nvarchar(36),@paging))+N'%' THROW;
END CATCH;
IF @@TRANCOUNT>0 ROLLBACK;
IF EXISTS(SELECT 1 FROM sys.triggers WHERE name=N'AuthorProfileDrafts_Names' AND is_disabled=1)
 OR (SELECT COUNT(*) FROM dbo.AuthorNames)<>(SELECT COUNT(*) FROM @kept)
 OR EXISTS(SELECT 1 FROM dbo.AuthorProfileDrafts WHERE AuthorId=@paging AND DisplayName=N'GUEST  zeta')
 THROW 53486,'The duplicate guard changed names or left the trigger disabled.',1;
-- #86 Add author: a Guest Author with no owning Account, a GUID slug and a
-- Draft in Editing; the creator is a Draft Contributor and is named by one
-- author_added Activity Event; nothing is submitted or approved.
DECLARE @added TABLE(id uniqueidentifier);
DECLARE @addedGuest uniqueidentifier,@authorCount int=(SELECT COUNT(*) FROM dbo.Authors),
 @addedEvents int=(SELECT COUNT(*) FROM dbo.ActivityEvents WHERE EventType='author_added');
INSERT @added EXEC dbo.AuthorProfileOperation @SessionId=@adminSession,@Action='add_author',@DisplayName=N'  Added guest ';
SELECT @addedGuest=id FROM @added;
IF @addedGuest IS NULL OR (SELECT COUNT(*) FROM @added)<>1
 OR NOT EXISTS(SELECT 1 FROM dbo.Authors WHERE Id=@addedGuest AND ActorId IS NULL AND Slug=LOWER(CONVERT(varchar(36),@addedGuest))
  AND ApprovedProfileRevisionId IS NULL AND LatestProfileRevisionId IS NULL AND OpenProfileSubmissionId IS NULL)
 OR NOT EXISTS(SELECT 1 FROM dbo.AuthorProfileDrafts WHERE AuthorId=@addedGuest AND DisplayName=N'Added guest' AND Status='editing'
  AND Biography IS NULL AND UpdatedByActorId=CONVERT(uniqueidentifier,@adminId))
 OR (SELECT COUNT(*) FROM dbo.AuthorProfileDraftContributors WHERE AuthorId=@addedGuest)<>1
 OR NOT EXISTS(SELECT 1 FROM dbo.AuthorProfileDraftContributors WHERE AuthorId=@addedGuest AND ActorId=CONVERT(uniqueidentifier,@adminId))
 OR EXISTS(SELECT 1 FROM dbo.AuthorProfileRevisions WHERE AuthorId=@addedGuest)
 OR EXISTS(SELECT 1 FROM dbo.AuthorProfileSubmissions WHERE AuthorId=@addedGuest)
 OR (SELECT COUNT(*) FROM dbo.ActivityEvents WHERE AuthorId=@addedGuest)<>1
 OR NOT EXISTS(SELECT 1 FROM dbo.ActivityEvents WHERE AuthorId=@addedGuest AND EventType='author_added' AND Outcome='success'
  AND ActorKind='account' AND ActingAccountId=@adminId AND ProfileRevisionId IS NULL AND Reason='completed')
 OR NOT EXISTS(SELECT 1 FROM dbo.AuthorNames WHERE AuthorId=@addedGuest AND NameKey=N'added guest')
 OR (SELECT COUNT(*) FROM dbo.Authors)<>@authorCount+1
 THROW 53490,'Add author did not create exactly a Guest Author with a Draft in Editing.',1;
SET @authorCount+=1;
-- Only Administrator+Writer may add an Author.
SET @mask=0;
WHILE @mask<8
BEGIN
 SELECT @session=sessionId FROM @people WHERE mask=@mask;
 IF (@mask & 5)<>5
 BEGIN
  BEGIN TRY
   EXEC dbo.AuthorProfileOperation @SessionId=@session,@Action='add_author',@DisplayName=N'Unauthorized guest';
   THROW 53491,'Add author allowed without Administrator+Writer.',1;
  END TRY BEGIN CATCH IF ERROR_NUMBER()<>53303 THROW; END CATCH;
 END;
 SET @mask+=1;
END;
-- A blank name (spaces, tabs, line breaks) and a taken name are refused, creating nothing.
DECLARE @refused TABLE(name nvarchar(200) NULL,error int);
INSERT @refused VALUES(NULL,53300),(N'   ',53300),(NCHAR(9)+NCHAR(10)+N' ',53300),
 (N'GUEST   zeta',53310),(N'added'+NCHAR(160)+N'GUEST',53310),(N'resubmitted pen name',53310);
DECLARE @refusedName nvarchar(200),@refusedError int;
DECLARE refused CURSOR LOCAL FAST_FORWARD FOR SELECT name,error FROM @refused;
OPEN refused;
FETCH NEXT FROM refused INTO @refusedName,@refusedError;
WHILE @@FETCH_STATUS=0
BEGIN
 BEGIN TRY
  EXEC dbo.AuthorProfileOperation @SessionId=@adminSession,@Action='add_author',@DisplayName=@refusedName;
  THROW 53492,'Add author accepted a blank or taken name.',1;
 END TRY BEGIN CATCH IF ERROR_NUMBER()<>@refusedError THROW; END CATCH;
 FETCH NEXT FROM refused INTO @refusedName,@refusedError;
END;
CLOSE refused; DEALLOCATE refused;
IF (SELECT COUNT(*) FROM dbo.Authors)<>@authorCount
 OR (SELECT COUNT(*) FROM dbo.ActivityEvents WHERE EventType='author_added')<>@addedEvents+1
 THROW 53493,'A refused Add author created an Author or logged an event.',1;
-- The guest's profile follows the normal flow: autosave, submit, independent approval.
DECLARE @guestToken binary(8),@guestSubmission uniqueidentifier,@guestRevision uniqueidentifier;
SELECT @guestToken=RowVersion FROM dbo.AuthorProfileDrafts WHERE AuthorId=@addedGuest;
EXEC dbo.AuthorProfileOperation @SessionId=@adminSession,@Action='autosave',@ProfileId=@addedGuest,@ExpectedRowVersion=@guestToken,
 @DisplayName=N'Added guest',@Biography=N'A fictional guest contributor.';
SELECT @guestToken=RowVersion FROM dbo.AuthorProfileDrafts WHERE AuthorId=@addedGuest;
EXEC dbo.AuthorProfileOperation @SessionId=@adminSession,@Action='submit',@ProfileId=@addedGuest,@ExpectedRowVersion=@guestToken;
SELECT @guestSubmission=OpenProfileSubmissionId,@guestRevision=LatestProfileRevisionId FROM dbo.Authors WHERE Id=@addedGuest;
EXEC dbo.AuthorProfileOperation @SessionId=@approverSession,@Action='approve',@ProfileId=@addedGuest,@SubmissionId=@guestSubmission,@ExpectedRevisionId=@guestRevision;
IF NOT EXISTS(SELECT 1 FROM dbo.Authors WHERE Id=@addedGuest AND ActorId IS NULL AND ApprovedProfileRevisionId=@guestRevision AND OpenProfileSubmissionId IS NULL)
 OR NOT EXISTS(SELECT 1 FROM dbo.AuthorProfileReviewDecisions WHERE SubmissionId=@guestSubmission AND Decision='approved' AND SelfReview=0)
 OR NOT EXISTS(SELECT 1 FROM dbo.AuthorProfileSubmissionContributors WHERE SubmissionId=@guestSubmission AND ActorId=CONVERT(uniqueidentifier,@adminId))
 OR (SELECT COUNT(*) FROM dbo.ActivityEvents WHERE AuthorId=@addedGuest AND EventType IN ('profile_submitted','profile_approved'))<>2
 THROW 53494,'A Guest Author''s profile was not submitted and approved through the normal flow.',1;
-- Self-approval: whoever created (contributed to) a guest's Draft is not an
-- independent Approver. Mask 7 creates a guest and mask 5 submits it: mask 7
-- without Administrator is refused, and with it the approval is a self-approval.
DECLARE @selfGuest uniqueidentifier,@selfSession nvarchar(36),@selfId nvarchar(36);
SELECT @selfSession=sessionId,@selfId=id FROM @people WHERE mask=7;
DELETE @added;
INSERT @added EXEC dbo.AuthorProfileOperation @SessionId=@selfSession,@Action='add_author',@DisplayName=N'Self-reviewed guest';
SELECT @selfGuest=id FROM @added;
SELECT @guestToken=RowVersion FROM dbo.AuthorProfileDrafts WHERE AuthorId=@selfGuest;
EXEC dbo.AuthorProfileOperation @SessionId=@adminSession,@Action='submit',@ProfileId=@selfGuest,@ExpectedRowVersion=@guestToken;
SELECT @guestSubmission=OpenProfileSubmissionId,@guestRevision=LatestProfileRevisionId FROM dbo.Authors WHERE Id=@selfGuest;
DELETE dbo.AuthRoleAssignments WHERE UserId=@selfId AND Role='Administrator';
BEGIN TRY
 EXEC dbo.AuthorProfileOperation @SessionId=@selfSession,@Action='approve',@ProfileId=@selfGuest,@SubmissionId=@guestSubmission,@ExpectedRevisionId=@guestRevision;
 THROW 53495,'The creator of a Guest Author approved it as an independent Approver.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53303 THROW; END CATCH;
INSERT dbo.AuthRoleAssignments(UserId,Role) VALUES(@selfId,'Administrator');
EXEC dbo.AuthorProfileOperation @SessionId=@selfSession,@Action='approve',@ProfileId=@selfGuest,@SubmissionId=@guestSubmission,@ExpectedRevisionId=@guestRevision;
IF NOT EXISTS(SELECT 1 FROM dbo.AuthorProfileReviewDecisions WHERE SubmissionId=@guestSubmission AND Decision='approved' AND SelfReview=1)
 THROW 53496,'Approval by a Guest Author''s creator was not recorded as self-approval.',1;
-- Role/session changes must be rechecked, rather than trusting a prior page load.
SELECT @token=RowVersion FROM dbo.AuthorProfileDrafts WHERE AuthorId=@profile;
DELETE dbo.AuthRoleAssignments WHERE UserId=@owner AND Role='Writer';
BEGIN TRY
 EXEC dbo.AuthorProfileOperation @SessionId=@ownerSession,@Action='autosave',@ProfileId=@profile,@ExpectedRowVersion=@token,@DisplayName=N'REVOKED';
 THROW 53459,'Revoked role still autosaved.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53303 THROW; END CATCH;
INSERT dbo.AuthRoleAssignments(UserId,Role) VALUES(@owner,'Writer');
-- The removed save action asks old pages to reload.
BEGIN TRY
 EXEC dbo.AuthorProfileOperation @SessionId=@ownerSession,@Action='save',@ProfileId=@profile,@DisplayName=N'OLD PAGE';
 THROW 53460,'Removed save action accepted.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53300 THROW; END CATCH;
UPDATE dbo.AuthUsers SET disabled=1 WHERE id=@owner;
BEGIN TRY
 EXEC dbo.AuthorProfileOperation @SessionId=@ownerSession,@Action='read',@ProfileId=@profile;
 THROW 53461,'Disabled account read the draft.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53303 THROW; END CATCH;
UPDATE dbo.AuthUsers SET disabled=0 WHERE id=@owner;
DELETE dbo.AuthSessions WHERE id=@ownerSession;
BEGIN TRY
 EXEC dbo.AuthorProfileOperation @SessionId=@ownerSession,@Action='read',@ProfileId=@profile;
 THROW 53462,'Revoked session read the draft.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53303 THROW; END CATCH;
PRINT 'Add author (Guest Authors: no owner, author_added event, roles, blank and taken names, normal review, self-approval by the creator), unique Author names (case, spacing, accents, pending renames, copy, submit and approval re-checks, duplicate guard), author search (paging, contains, Guest and own flags, roles), draft autosave, stale tokens, submit snapshots, withdrawal by edit, copy into draft, ownership, full role matrix, review and self-approval rules (owner, submitter, contributor), atomic approval, live authorization and approved projection passed. Fictional fixtures retained in this disposable database.';
