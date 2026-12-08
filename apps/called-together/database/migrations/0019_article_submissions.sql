-- #28, app ADR 0002: Article Submissions and review, as author profiles have
-- since 0012. Submit copies the Draft into an unchangeable Submitted Version
-- (stored as an ArticleRevisions row; the storage names keep "Revision" until
-- the rename that follows #28) and records a Submission of it; any Draft edit withdraws
-- an open Submission; an Approver requests changes on exactly the open
-- Submission's Submitted Version. Approval and publication arrive with #29.
--
-- Submissions, their contributors, withdrawals and decisions are append-only.
-- dbo.ArticleOperation is replaced in place (CREATE OR ALTER), keeping its
-- EXECUTE grant. Apply before deploying the app that uses the new actions.

-- The address is part of what an Approver reviews and what approval publishes.
ALTER TABLE dbo.ArticleRevisions ADD Slug varchar(160) COLLATE Latin1_General_100_BIN2 NULL;
EXEC sys.sp_executesql N'ALTER TABLE dbo.ArticleRevisions ADD CONSTRAINT CK_ArticleRevisions_Slug CHECK (Slug IS NULL OR (DATALENGTH(Slug) BETWEEN 1 AND 160 AND Slug NOT LIKE ''%[^a-z0-9-]%'' AND LEFT(Slug, 1) <> ''-'' AND RIGHT(Slug, 1) <> ''-'' AND Slug NOT LIKE ''%--%''))';

CREATE TABLE dbo.ArticleSubmissions (
 Id uniqueidentifier NOT NULL CONSTRAINT PK_ArticleSubmissions PRIMARY KEY,
 ArticleId uniqueidentifier NOT NULL,
 RevisionId uniqueidentifier NOT NULL,
 SubmittedByActorId uniqueidentifier NOT NULL,
 SubmittedByName nvarchar(200) NOT NULL,
 SubmittedAt datetime2(3) NOT NULL CONSTRAINT DF_ArticleSubmissions_Time DEFAULT SYSUTCDATETIME(),
 -- Each Submitted Version is submitted once; resubmitting takes a new one.
 CONSTRAINT UQ_ArticleSubmissions_Revision UNIQUE(RevisionId),
 CONSTRAINT UQ_ArticleSubmissions_Article UNIQUE(ArticleId,Id),
 CONSTRAINT FK_ArticleSubmissions_Revision FOREIGN KEY(ArticleId,RevisionId) REFERENCES dbo.ArticleRevisions(ArticleId,Id),
 CONSTRAINT FK_ArticleSubmissions_Actor FOREIGN KEY(SubmittedByActorId) REFERENCES dbo.EditorialActors(Id)
);
-- The Draft Contributors copied at submit, for the Self-approval rule.
CREATE TABLE dbo.ArticleSubmissionContributors (
 SubmissionId uniqueidentifier NOT NULL,
 ActorId uniqueidentifier NOT NULL,
 CONSTRAINT PK_ArticleSubmissionContributors PRIMARY KEY(SubmissionId,ActorId),
 CONSTRAINT FK_ArticleSubmissionContributors_Submission FOREIGN KEY(SubmissionId) REFERENCES dbo.ArticleSubmissions(Id),
 CONSTRAINT FK_ArticleSubmissionContributors_Actor FOREIGN KEY(ActorId) REFERENCES dbo.EditorialActors(Id)
);
-- copied: Copy into draft (#30).
CREATE TABLE dbo.ArticleSubmissionWithdrawals (
 SubmissionId uniqueidentifier NOT NULL CONSTRAINT PK_ArticleSubmissionWithdrawals PRIMARY KEY,
 ArticleId uniqueidentifier NOT NULL,
 Reason varchar(20) NOT NULL CONSTRAINT CK_ArticleSubmissionWithdrawals_Reason CHECK (Reason IN ('edited','copied')),
 WithdrawnByActorId uniqueidentifier NOT NULL,
 WithdrawnAt datetime2(3) NOT NULL CONSTRAINT DF_ArticleSubmissionWithdrawals_Time DEFAULT SYSUTCDATETIME(),
 CONSTRAINT FK_ArticleSubmissionWithdrawals_Submission FOREIGN KEY(ArticleId,SubmissionId) REFERENCES dbo.ArticleSubmissions(ArticleId,Id),
 CONSTRAINT FK_ArticleSubmissionWithdrawals_Actor FOREIGN KEY(WithdrawnByActorId) REFERENCES dbo.EditorialActors(Id)
);
-- approved arrives with #29. The 0001 ReviewDecisions table, keyed by revision,
-- is left as it is.
CREATE TABLE dbo.ArticleReviewDecisions (
 Id uniqueidentifier NOT NULL CONSTRAINT PK_ArticleReviewDecisions PRIMARY KEY,
 SubmissionId uniqueidentifier NOT NULL,
 Decision varchar(20) NOT NULL CONSTRAINT CK_ArticleReviewDecisions_Decision CHECK (Decision IN ('approved','changes_requested')),
 Feedback nvarchar(4000) NULL,
 -- The language the Approver wrote the feedback in; it may differ from the Article's.
 FeedbackLanguage varchar(2) NULL CONSTRAINT CK_ArticleReviewDecisions_FeedbackLanguage CHECK (FeedbackLanguage IN ('en','es')),
 ReviewerActorId uniqueidentifier NOT NULL,
 ReviewerName nvarchar(200) NOT NULL,
 -- The reviewer owned the Article, submitted it or shaped the Submitted Version
 -- (allowed only for an Administrator who is also a Writer).
 SelfReview bit NOT NULL,
 DecidedAt datetime2(3) NOT NULL CONSTRAINT DF_ArticleReviewDecisions_Time DEFAULT SYSUTCDATETIME(),
 CONSTRAINT UQ_ArticleReviewDecisions_Submission UNIQUE(SubmissionId),
 CONSTRAINT CK_ArticleReviewDecisions_Feedback CHECK (Decision='approved' OR (Feedback IS NOT NULL AND LEN(LTRIM(RTRIM(Feedback)))>0)),
 CONSTRAINT CK_ArticleReviewDecisions_Language CHECK (Feedback IS NULL OR FeedbackLanguage IS NOT NULL),
 CONSTRAINT FK_ArticleReviewDecisions_Submission FOREIGN KEY(SubmissionId) REFERENCES dbo.ArticleSubmissions(Id),
 CONSTRAINT FK_ArticleReviewDecisions_Actor FOREIGN KEY(ReviewerActorId) REFERENCES dbo.EditorialActors(Id)
);
EXEC sys.sp_executesql N'CREATE TRIGGER dbo.ArticleSubmissions_Immutable ON dbo.ArticleSubmissions INSTEAD OF UPDATE,DELETE AS BEGIN THROW 53320,''Article review history is immutable.'',1; END';
EXEC sys.sp_executesql N'CREATE TRIGGER dbo.ArticleSubmissionContributors_Immutable ON dbo.ArticleSubmissionContributors INSTEAD OF UPDATE,DELETE AS BEGIN THROW 53320,''Article review history is immutable.'',1; END';
EXEC sys.sp_executesql N'CREATE TRIGGER dbo.ArticleSubmissionWithdrawals_Immutable ON dbo.ArticleSubmissionWithdrawals INSTEAD OF UPDATE,DELETE AS BEGIN THROW 53320,''Article review history is immutable.'',1; END';
EXEC sys.sp_executesql N'CREATE TRIGGER dbo.ArticleReviewDecisions_Immutable ON dbo.ArticleReviewDecisions INSTEAD OF UPDATE,DELETE AS BEGIN THROW 53320,''Article review history is immutable.'',1; END';
-- A Submitted Version keeps exactly what the Approver read: only its Status
-- may change (approval, #29). Rows never submitted, such as legacy rows,
-- are not affected. Deleting a Submitted Version is already refused by the
-- Submission's foreign key.
EXEC sys.sp_executesql N'CREATE TRIGGER dbo.ArticleRevisions_Submitted ON dbo.ArticleRevisions AFTER UPDATE AS
BEGIN
 SET NOCOUNT ON;
 IF EXISTS(SELECT 1 FROM deleted d JOIN inserted i ON i.Id=d.Id JOIN dbo.ArticleSubmissions s ON s.RevisionId=d.Id
  WHERE EXISTS(
   SELECT d.ArticleId,d.RevisionNumber,CONVERT(varbinary(max),d.Title),CONVERT(varbinary(max),d.Summary),CONVERT(varbinary(max),d.BodyJson),
    CONVERT(varbinary(max),d.Slug),CONVERT(varbinary(max),d.SeoDescription),CONVERT(varbinary(max),d.SharingImageUrl),
    CONVERT(varbinary(max),d.SharingImageAlt),d.CreatedByActorId,d.SubmittedByActorId,d.SubmittedAt
   EXCEPT
   SELECT i.ArticleId,i.RevisionNumber,CONVERT(varbinary(max),i.Title),CONVERT(varbinary(max),i.Summary),CONVERT(varbinary(max),i.BodyJson),
    CONVERT(varbinary(max),i.Slug),CONVERT(varbinary(max),i.SeoDescription),CONVERT(varbinary(max),i.SharingImageUrl),
    CONVERT(varbinary(max),i.SharingImageAlt),i.CreatedByActorId,i.SubmittedByActorId,i.SubmittedAt))
  THROW 53320,''Submitted article content is immutable.'',1;
END';

-- At most one Submission awaits review per Article; NULL means none.
ALTER TABLE dbo.Articles ADD OpenSubmissionId uniqueidentifier NULL;
EXEC sys.sp_executesql N'ALTER TABLE dbo.Articles ADD CONSTRAINT FK_Articles_OpenSubmission FOREIGN KEY(Id,OpenSubmissionId) REFERENCES dbo.ArticleSubmissions(ArticleId,Id)';

-- New event type: an Article Submission withdrawn by an edit. Article review
-- events name the Article and the Submitted Version. Other types and targets
-- are unchanged from 0017 and 0018.
ALTER TABLE dbo.ActivityEvents DROP CONSTRAINT CK_ActivityEvents_Type, CK_ActivityEvents_Target;
EXEC sys.sp_executesql N'ALTER TABLE dbo.ActivityEvents ADD
 CONSTRAINT CK_ActivityEvents_Type CHECK (EventType IN (
  ''account_created'',''account_bootstrapped'',''setup_completed'',''role_granted'',''role_revoked'',
  ''account_enabled'',''account_disabled'',''login'',''logout'',''sessions_revoked'',''password_reset'',''auth_cutover'',''invitation_renewed'',
  ''article_created'',''article_edited'',''article_archived'',''article_submitted'',''article_withdrawn'',''changes_requested'',
  ''article_approved'',''article_published'',''article_unpublished'',
  ''profile_saved'',''profile_submitted'',''profile_changes_requested'',''profile_approved'',
  ''profile_withdrawn'',''profile_copied_to_draft'',''author_added'')),
 CONSTRAINT CK_ActivityEvents_Target CHECK (
  (EventType=''article_created''
   AND ArticleId IS NOT NULL AND AuthorId IS NULL AND ProfileRevisionId IS NULL)
  OR (EventType IN (''article_edited'',''article_archived'',''article_submitted'',''article_withdrawn'',''changes_requested'',''article_approved'',''article_published'',''article_unpublished'')
   AND ArticleId IS NOT NULL AND RevisionId IS NOT NULL AND AuthorId IS NULL AND ProfileRevisionId IS NULL)
  OR (EventType IN (''profile_saved'',''profile_submitted'',''profile_changes_requested'',''profile_approved'',''profile_withdrawn'',''profile_copied_to_draft'')
   AND AuthorId IS NOT NULL AND ProfileRevisionId IS NOT NULL AND ArticleId IS NULL AND RevisionId IS NULL)
  OR (EventType=''author_added''
   AND AuthorId IS NOT NULL AND ProfileRevisionId IS NULL AND ArticleId IS NULL AND RevisionId IS NULL AND TargetAccountId IS NULL)
  OR (EventType NOT IN (''article_created'',''article_edited'',''article_archived'',''article_submitted'',''article_withdrawn'',''changes_requested'',''article_approved'',''article_published'',''article_unpublished'',
   ''profile_saved'',''profile_submitted'',''profile_changes_requested'',''profile_approved'',''profile_withdrawn'',''profile_copied_to_draft'',''author_added'')
   AND AuthorId IS NULL AND ProfileRevisionId IS NULL AND (EventType=''auth_cutover'' OR TargetAccountId IS NOT NULL)))';

-- Writers create, read, autosave, search and submit; Approvers list, read and
-- request changes on open Submissions.
EXEC sys.sp_executesql N'CREATE OR ALTER PROCEDURE dbo.ArticleOperation
 @SessionId nvarchar(36), @Action varchar(20), @ArticleId uniqueidentifier=NULL,
 @Language varchar(2)=NULL, @AuthorId uniqueidentifier=NULL, @ExpectedRowVersion binary(8)=NULL,
 @Title nvarchar(300)=NULL, @Summary nvarchar(2000)=NULL, @BodyJson nvarchar(max)=NULL,
 @SeoDescription nvarchar(500)=NULL, @SharingImageUrl nvarchar(2048)=NULL, @SharingImageAlt nvarchar(500)=NULL,
 @SlugMode varchar(10)=NULL, @Slug varchar(160)=NULL, @SlugCandidates nvarchar(max)=NULL,
 @Query nvarchar(200)=NULL, @Page int=NULL,
 @SubmissionId uniqueidentifier=NULL, @ExpectedRevisionId uniqueidentifier=NULL, @Feedback nvarchar(max)=NULL, @FeedbackLanguage varchar(2)=NULL
AS
BEGIN
 SET NOCOUNT ON; SET XACT_ABORT ON;
 BEGIN TRANSACTION;
 BEGIN TRY
  DECLARE @lock int,@actor uniqueidentifier,@user nvarchar(36),@name nvarchar(200),@writer bit=0,@approver bit=0,@admin bit=0,
   @rowVersion binary(8),@currentSlug varchar(160),@newSlug varchar(160),@slugError varchar(10),
   @open uniqueidentifier,@owner uniqueidentifier,@published uniqueidentifier,@status varchar(20),
   @revision uniqueidentifier,@number int,@submittedRevision uniqueidentifier,@submitter uniqueidentifier,@self bit=0,
   @hasContent bit=0;
  -- Same lock as profile edits and account role changes: a role change cannot
  -- interleave with a write it forbids, and two saves of one Draft cannot both
  -- pass the token check. Saves queue behind each other for milliseconds; a
  -- wait over 5 seconds returns 53503 and the editor retries.
  EXEC @lock=sys.sp_getapplock @Resource=N''CalledTogether:accounts:administration'',@LockMode=''Exclusive'',@LockOwner=''Transaction'',@LockTimeout=5000;
  IF @lock<0 THROW 53503,''Articles are busy. Try again.'',1;
  SELECT @actor=u.actorId,@user=u.id,@name=u.name FROM dbo.AuthSessions s JOIN dbo.AuthUsers u ON u.id=s.userId
   WHERE s.id=@SessionId AND s.expiresAt>SYSUTCDATETIME() AND u.disabled=0 AND u.activatedAt IS NOT NULL AND u.emailVerified=1
    AND EXISTS(SELECT 1 FROM dbo.AuthInvitations i WHERE i.UserId=u.id AND i.AcceptedAt IS NOT NULL);
  IF @actor IS NULL THROW 53303,''Editorial access required.'',1;
  IF EXISTS(SELECT 1 FROM dbo.AuthRoleAssignments WHERE UserId=@user AND Role=''Writer'') SET @writer=1;
  IF EXISTS(SELECT 1 FROM dbo.AuthRoleAssignments WHERE UserId=@user AND Role=''Approver'') SET @approver=1;
  IF EXISTS(SELECT 1 FROM dbo.AuthRoleAssignments WHERE UserId=@user AND Role=''Administrator'') SET @admin=1;
  IF @Action IS NULL OR @Action NOT IN (''create'',''read'',''autosave'',''search'',''submit'',''review_list'',''review_read'',''request_changes'')
   THROW 53300,''Invalid article operation.'',1;
  -- Administrator alone cannot write; reviewing needs the Approver role.
  IF @Action IN (''create'',''read'',''autosave'',''search'',''submit'') AND @writer=0 THROW 53303,''Writer access required.'',1;
  IF @Action IN (''review_list'',''review_read'',''request_changes'') AND @approver=0 THROW 53303,''Approver access required.'',1;

  -- Search: a Writer sees the Articles they own; an Administrator who is also a
  -- Writer sees every Article. Matches the Draft or Published title or slug, or
  -- the Author''s Draft or approved name; most recently edited first.
  IF @Action=''search''
  BEGIN
   IF @Page IS NULL SET @Page=1;
   IF @Page<1 OR @Page>10000 THROW 53300,''Invalid search page.'',1;
   SET @Query=LTRIM(RTRIM(ISNULL(@Query,N'''')));
   WITH matches AS (
    SELECT a.Id AS id,a.Language AS language,d.Title AS title,p.Title AS publishedTitle,d.Slug AS slug,a.Slug AS publishedSlug,
     n.Name AS authorName,CASE WHEN au.ActorId IS NULL THEN 1 ELSE 0 END AS guest,
     d.Status AS status,d.UpdatedAt AS updatedAt,a.PublishedAt AS publishedAt,
     ROW_NUMBER() OVER (ORDER BY d.UpdatedAt DESC,a.Id) AS position
    FROM dbo.Articles a JOIN dbo.ArticleDrafts d ON d.ArticleId=a.Id
    JOIN dbo.Authors au ON au.Id=a.PrimaryAuthorId
    LEFT JOIN dbo.ArticleRevisions p ON p.ArticleId=a.Id AND p.Id=a.PublishedRevisionId
    LEFT JOIN dbo.AuthorProfileDrafts ad ON ad.AuthorId=au.Id
    LEFT JOIN dbo.AuthorProfileRevisions av ON av.AuthorId=au.Id AND av.Id=au.ApprovedProfileRevisionId
    CROSS APPLY (SELECT COALESCE(ad.DisplayName,av.DisplayName,N'''') AS Name) n
    WHERE a.ArchivedAt IS NULL AND (@admin=1 OR au.ActorId=@actor)
     AND (@Query=N''''
      OR CHARINDEX(@Query,ISNULL(d.Title,N'''') COLLATE Latin1_General_100_CI_AS)>0
      OR CHARINDEX(@Query,ISNULL(p.Title,N'''') COLLATE Latin1_General_100_CI_AS)>0
      OR CHARINDEX(@Query,CONVERT(nvarchar(160),ISNULL(d.Slug,'''')) COLLATE Latin1_General_100_CI_AS)>0
      OR CHARINDEX(@Query,CONVERT(nvarchar(160),ISNULL(a.Slug,'''')) COLLATE Latin1_General_100_CI_AS)>0
      OR CHARINDEX(@Query,ISNULL(ad.DisplayName,N'''') COLLATE Latin1_General_100_CI_AS)>0
      OR CHARINDEX(@Query,ISNULL(av.DisplayName,N'''') COLLATE Latin1_General_100_CI_AS)>0))
   SELECT id,language,title,publishedTitle,slug,publishedSlug,authorName,guest,status,updatedAt,publishedAt,
    CASE WHEN @Page<10000 AND EXISTS(SELECT 1 FROM matches WHERE position>@Page*20) THEN 1 ELSE 0 END AS hasMore
    FROM matches WHERE position>(@Page-1)*20 AND position<=@Page*20 ORDER BY position;
   COMMIT; RETURN;
  END;

  -- Review list: every Article Submission awaiting review, oldest first, with
  -- the Submitted Version''s title (what the Approver will read).
  IF @Action=''review_list''
  BEGIN
   SELECT a.Id AS id,a.Language AS language,v.Title AS title,
    n.Name AS authorName,CASE WHEN au.ActorId IS NULL THEN 1 ELSE 0 END AS guest,
    s.Id AS submissionId,s.SubmittedByName AS submittedBy,s.SubmittedAt AS submittedAt,
    CASE WHEN a.PublishedRevisionId IS NULL THEN 0 ELSE 1 END AS published
    FROM dbo.Articles a JOIN dbo.ArticleSubmissions s ON s.ArticleId=a.Id AND s.Id=a.OpenSubmissionId
    JOIN dbo.ArticleRevisions v ON v.ArticleId=s.ArticleId AND v.Id=s.RevisionId
    JOIN dbo.Authors au ON au.Id=a.PrimaryAuthorId
    LEFT JOIN dbo.AuthorProfileDrafts ad ON ad.AuthorId=au.Id
    LEFT JOIN dbo.AuthorProfileRevisions av ON av.AuthorId=au.Id AND av.Id=au.ApprovedProfileRevisionId
    CROSS APPLY (SELECT COALESCE(av.DisplayName,ad.DisplayName,N'''') AS Name) n
    WHERE a.ArchivedAt IS NULL
    ORDER BY s.SubmittedAt,s.Id;
   COMMIT; RETURN;
  END;

  -- Create: Language and Author are chosen now and never change. A Writer''s
  -- own Author must have a profile Draft first; crediting any other Author,
  -- Guest Authors included, needs an Administrator who is also a Writer.
  IF @Action=''create''
  BEGIN
   IF @Language IS NULL OR @Language NOT IN (''en'',''es'') THROW 53300,''Choose the article''''s language.'',1;
   IF @AuthorId IS NULL
    SELECT TOP(1) @AuthorId=au.Id FROM dbo.Authors au LEFT JOIN dbo.AuthorProfileDrafts ad ON ad.AuthorId=au.Id
     WHERE au.ActorId=@actor ORDER BY CASE WHEN ad.AuthorId IS NULL THEN 1 ELSE 0 END,au.CreatedAt,au.Id;
   ELSE IF NOT EXISTS(SELECT 1 FROM dbo.Authors au WHERE au.Id=@AuthorId AND (au.ActorId=@actor OR @admin=1))
    THROW 53303,''Article author not allowed.'',1;
   -- The same refusal whether the Writer named their own Author or not.
   IF @AuthorId IS NULL OR NOT EXISTS(SELECT 1 FROM dbo.AuthorProfileDrafts WHERE AuthorId=@AuthorId)
    THROW 53312,''Create your author profile first.'',1;
   SET @ArticleId=NEWID();
   INSERT dbo.Articles(Id,PrimaryAuthorId,Language,Slug) VALUES(@ArticleId,@AuthorId,@Language,NULL);
   INSERT dbo.ArticleDrafts(ArticleId,Status,UpdatedByActorId) VALUES(@ArticleId,''editing'',@actor);
   INSERT dbo.ArticleDraftContributors(ArticleId,ActorId) VALUES(@ArticleId,@actor);
   INSERT dbo.ActivityEvents(Id,EventType,Outcome,ActorKind,ActingAccountId,ArticleId,Reason,CorrelationId)
    VALUES(NEWID(),''article_created'',''success'',''account'',@user,@ArticleId,''completed'',@ArticleId);
   SELECT @ArticleId AS id,RowVersion AS rowVersion FROM dbo.ArticleDrafts WHERE ArticleId=@ArticleId;
   COMMIT; RETURN;
  END;

  -- Writer actions: the Author''s Account owns the Article; an Administrator who
  -- is also a Writer may edit any Article. Approvers may review any Article.
  IF @ArticleId IS NULL OR NOT EXISTS(SELECT 1 FROM dbo.Articles a JOIN dbo.Authors au ON au.Id=a.PrimaryAuthorId
    WHERE a.Id=@ArticleId AND a.ArchivedAt IS NULL
     AND (@Action IN (''review_read'',''request_changes'') OR au.ActorId=@actor OR @admin=1))
   THROW 53303,''Article access denied.'',1;
  SELECT @open=a.OpenSubmissionId,@owner=au.ActorId,@published=a.PublishedRevisionId,
   @status=d.Status,@rowVersion=d.RowVersion,@currentSlug=d.Slug
   FROM dbo.Articles a JOIN dbo.Authors au ON au.Id=a.PrimaryAuthorId JOIN dbo.ArticleDrafts d ON d.ArticleId=a.Id
   WHERE a.Id=@ArticleId;

  IF @Action=''read''
  BEGIN
   -- The Draft, its Published identity, the open Submission, and the latest
   -- Submission''s feedback when changes were requested on it: it stays through
   -- edits until the writer submits again (as for profiles).
   SELECT a.Id AS id,a.Language AS language,au.Id AS authorId,n.Name AS authorName,
    CASE WHEN au.ActorId IS NULL THEN 1 ELSE 0 END AS guest,CASE WHEN au.ActorId=@actor THEN 1 ELSE 0 END AS ownArticle,
    YEAR(a.CreatedAt) AS createdYear,d.Title AS title,d.Summary AS summary,d.BodyJson AS bodyJson,d.Slug AS slug,
    d.SeoDescription AS seoDescription,d.SharingImageUrl AS sharingImageUrl,d.SharingImageAlt AS sharingImageAlt,
    d.Status AS status,d.RowVersion AS rowVersion,d.UpdatedAt AS updatedAt,
    a.Slug AS publishedSlug,p.Title AS publishedTitle,a.PublishedAt AS publishedAt,
    a.OpenSubmissionId AS openSubmissionId,f.Feedback AS feedback,f.FeedbackLanguage AS feedbackLanguage,
    f.ReviewerName AS feedbackBy,f.DecidedAt AS feedbackAt
    FROM dbo.Articles a JOIN dbo.ArticleDrafts d ON d.ArticleId=a.Id JOIN dbo.Authors au ON au.Id=a.PrimaryAuthorId
    LEFT JOIN dbo.ArticleRevisions p ON p.ArticleId=a.Id AND p.Id=a.PublishedRevisionId
    LEFT JOIN dbo.AuthorProfileDrafts ad ON ad.AuthorId=au.Id
    LEFT JOIN dbo.AuthorProfileRevisions av ON av.AuthorId=au.Id AND av.Id=au.ApprovedProfileRevisionId
    CROSS APPLY (SELECT COALESCE(ad.DisplayName,av.DisplayName,N'''') AS Name) n
    OUTER APPLY (SELECT r.Feedback,r.FeedbackLanguage,r.ReviewerName,r.DecidedAt
     FROM (SELECT TOP(1) s.Id FROM dbo.ArticleSubmissions s WHERE s.ArticleId=a.Id ORDER BY s.SubmittedAt DESC,s.Id) l
     JOIN dbo.ArticleReviewDecisions r ON r.SubmissionId=l.Id
     WHERE d.Status<>''submitted'' AND r.Decision=''changes_requested'') f
    WHERE a.Id=@ArticleId;
   COMMIT; RETURN;
  END;

  IF @Action=''review_read''
  BEGIN
   -- 1) the Article and its Author, 2) the open Submission''s Submitted Version
   -- (none when nothing awaits review), 3) who shaped it, 4) every Submission
   -- with its decision or withdrawal, newest first.
   SELECT a.Id AS id,a.Language AS language,n.Name AS authorName,CASE WHEN au.ActorId IS NULL THEN 1 ELSE 0 END AS guest,
    au.ActorId AS ownerActorId,a.OpenSubmissionId AS openSubmissionId,d.Status AS status,
    a.Slug AS publishedSlug,p.Title AS publishedTitle,a.PublishedAt AS publishedAt
    FROM dbo.Articles a JOIN dbo.ArticleDrafts d ON d.ArticleId=a.Id JOIN dbo.Authors au ON au.Id=a.PrimaryAuthorId
    LEFT JOIN dbo.ArticleRevisions p ON p.ArticleId=a.Id AND p.Id=a.PublishedRevisionId
    LEFT JOIN dbo.AuthorProfileDrafts ad ON ad.AuthorId=au.Id
    LEFT JOIN dbo.AuthorProfileRevisions av ON av.AuthorId=au.Id AND av.Id=au.ApprovedProfileRevisionId
    CROSS APPLY (SELECT COALESCE(av.DisplayName,ad.DisplayName,N'''') AS Name) n
    WHERE a.Id=@ArticleId;
   SELECT s.Id AS submissionId,v.Id AS versionId,v.Title AS title,v.Summary AS summary,
    v.BodyJson AS bodyJson,v.Slug AS slug,v.SeoDescription AS seoDescription,v.SharingImageUrl AS sharingImageUrl,
    v.SharingImageAlt AS sharingImageAlt,s.SubmittedByActorId AS submittedByActorId,s.SubmittedByName AS submittedBy,s.SubmittedAt AS submittedAt
    FROM dbo.ArticleSubmissions s JOIN dbo.ArticleRevisions v ON v.ArticleId=s.ArticleId AND v.Id=s.RevisionId
    WHERE s.Id=@open;
   SELECT c.ActorId AS actorId,e.DisplayName AS name FROM dbo.ArticleSubmissionContributors c
    JOIN dbo.EditorialActors e ON e.Id=c.ActorId WHERE c.SubmissionId=@open ORDER BY e.DisplayName,c.ActorId;
   SELECT s.Id AS id,s.SubmittedByName AS submittedBy,s.SubmittedAt AS submittedAt,
    r.Decision AS decision,r.Feedback AS feedback,r.FeedbackLanguage AS feedbackLanguage,r.ReviewerName AS reviewedBy,r.DecidedAt AS decidedAt,r.SelfReview AS selfReview,
    w.WithdrawnAt AS withdrawnAt
    FROM dbo.ArticleSubmissions s
    LEFT JOIN dbo.ArticleReviewDecisions r ON r.SubmissionId=s.Id
    LEFT JOIN dbo.ArticleSubmissionWithdrawals w ON w.SubmissionId=s.Id
    WHERE s.ArticleId=@ArticleId ORDER BY s.SubmittedAt DESC,s.Id;
   COMMIT; RETURN;
  END;

  IF @Action=''submit''
  BEGIN
   -- Submit exactly the Draft the writer last saw.
   IF @ExpectedRowVersion IS NULL OR @rowVersion<>@ExpectedRowVersion
    THROW 53309,''Article changed. Reload before submitting.'',1;
   IF @open IS NOT NULL OR @status=''submitted'' THROW 53309,''This article is already awaiting review.'',1;
   SELECT @Title=Title,@Summary=Summary,@BodyJson=BodyJson,@Slug=Slug,@SeoDescription=SeoDescription,
    @SharingImageUrl=SharingImageUrl,@SharingImageAlt=SharingImageAlt
    FROM dbo.ArticleDrafts WHERE ArticleId=@ArticleId;
   -- Completeness: what a published article needs. SEO and sharing are optional.
   -- A body counts only with text or an image: an emptied editor still saves a
   -- blank paragraph. Walks the version 1 node tree (domain/articles.ts).
   IF @BodyJson IS NOT NULL
   BEGIN
    WITH nodes AS (
     SELECT j.value AS node FROM OPENJSON(@BodyJson,''$.content.content'') j WHERE j.type=5
     UNION ALL
     SELECT c.value FROM nodes n CROSS APPLY OPENJSON(n.node,''$.content'') c WHERE c.type=5)
    SELECT @hasContent=CASE WHEN EXISTS(SELECT 1 FROM nodes n
      CROSS APPLY OPENJSON(n.node) WITH (type nvarchar(20) ''$.type'',text nvarchar(max) ''$.text'') x
      WHERE x.type=''image''
       OR (x.type=''text'' AND LEN(TRANSLATE(x.text,NCHAR(9)+NCHAR(10)+NCHAR(13),N''   ''))>0)) THEN 1 ELSE 0 END;
   END;
   IF @Title IS NULL OR @Summary IS NULL OR @hasContent=0 OR @Slug IS NULL
    THROW 53300,''Add a title, summary, body and address before submitting.'',1;
   -- Binary comparison: a capitalization fix is a change.
   IF EXISTS(SELECT 1 FROM dbo.ArticleRevisions p JOIN dbo.Articles a ON a.Id=p.ArticleId AND a.PublishedRevisionId=p.Id
    WHERE p.ArticleId=@ArticleId
     AND p.Title COLLATE Latin1_General_100_BIN2=@Title COLLATE Latin1_General_100_BIN2
     AND p.Summary COLLATE Latin1_General_100_BIN2=@Summary COLLATE Latin1_General_100_BIN2
     AND p.BodyJson COLLATE Latin1_General_100_BIN2=@BodyJson COLLATE Latin1_General_100_BIN2
     AND ISNULL(a.Slug,'''')=@Slug
     AND ISNULL(p.SeoDescription,N'''') COLLATE Latin1_General_100_BIN2=ISNULL(@SeoDescription,N'''') COLLATE Latin1_General_100_BIN2
     AND ISNULL(p.SharingImageUrl,N'''') COLLATE Latin1_General_100_BIN2=ISNULL(@SharingImageUrl,N'''') COLLATE Latin1_General_100_BIN2
     AND ISNULL(p.SharingImageAlt,N'''') COLLATE Latin1_General_100_BIN2=ISNULL(@SharingImageAlt,N'''') COLLATE Latin1_General_100_BIN2)
    THROW 53300,''Nothing to submit: the draft matches the published article.'',1;
   -- The Approver reads the Submitted Version: an unchangeable copy of the Draft.
   SET @revision=NEWID(); SET @SubmissionId=NEWID();
   SELECT @number=ISNULL(MAX(RevisionNumber),0)+1 FROM dbo.ArticleRevisions WHERE ArticleId=@ArticleId;
   INSERT dbo.ArticleRevisions(Id,ArticleId,RevisionNumber,Title,Summary,BodyJson,Slug,SeoDescription,SharingImageUrl,SharingImageAlt,
    Status,CreatedByActorId,SubmittedByActorId,SubmittedAt)
    VALUES(@revision,@ArticleId,@number,@Title,@Summary,@BodyJson,@Slug,@SeoDescription,@SharingImageUrl,@SharingImageAlt,
     ''submitted'',@actor,@actor,SYSUTCDATETIME());
   INSERT dbo.ArticleSubmissions(Id,ArticleId,RevisionId,SubmittedByActorId,SubmittedByName)
    VALUES(@SubmissionId,@ArticleId,@revision,@actor,@name);
   INSERT dbo.ArticleSubmissionContributors(SubmissionId,ActorId)
    SELECT @SubmissionId,ActorId FROM dbo.ArticleDraftContributors WHERE ArticleId=@ArticleId;
   UPDATE dbo.Articles SET OpenSubmissionId=@SubmissionId,UpdatedAt=SYSUTCDATETIME() WHERE Id=@ArticleId;
   UPDATE dbo.ArticleDrafts SET Status=''submitted'' WHERE ArticleId=@ArticleId;
   INSERT dbo.ActivityEvents(Id,EventType,Outcome,ActorKind,ActingAccountId,ArticleId,RevisionId,Reason,CorrelationId)
    VALUES(NEWID(),''article_submitted'',''success'',''account'',@user,@ArticleId,@revision,''completed'',@SubmissionId);
   SELECT @SubmissionId AS id,@revision AS versionId,RowVersion AS rowVersion FROM dbo.ArticleDrafts WHERE ArticleId=@ArticleId;
   COMMIT; RETURN;
  END;

  IF @Action=''request_changes''
  BEGIN
   -- Only the open Submission can be decided, and only as the Approver saw it:
   -- an edit would have withdrawn it in the same lock.
   SELECT @submittedRevision=s.RevisionId,@submitter=s.SubmittedByActorId
    FROM dbo.ArticleSubmissions s WHERE s.Id=@SubmissionId AND s.ArticleId=@ArticleId;
   IF @submittedRevision IS NULL OR @open IS NULL OR @open<>@SubmissionId
    OR @ExpectedRevisionId IS NULL OR @ExpectedRevisionId<>@submittedRevision
    THROW 53309,''This submission is no longer awaiting review. Reload.'',1;
   SET @Feedback=NULLIF(LTRIM(RTRIM(@Feedback)),N'''');
   IF @Feedback IS NULL OR LEN(@Feedback)>4000 THROW 53300,''Invalid review feedback.'',1;
   -- The Approver may write in either language; the article''s is the default.
   IF @FeedbackLanguage IS NULL SELECT @FeedbackLanguage=Language FROM dbo.Articles WHERE Id=@ArticleId;
   IF @FeedbackLanguage NOT IN (''en'',''es'') THROW 53300,''Choose the feedback''''s language.'',1;
   -- Authorship: the owner, the submitter, or anyone who shaped the Submitted Version.
   IF @owner=@actor OR @submitter=@actor
    OR EXISTS(SELECT 1 FROM dbo.ArticleSubmissionContributors WHERE SubmissionId=@SubmissionId AND ActorId=@actor)
    SET @self=1;
   IF @self=1 AND (@admin=0 OR @writer=0) THROW 53303,''An independent Approver must review this article.'',1;
   INSERT dbo.ArticleReviewDecisions(Id,SubmissionId,Decision,Feedback,FeedbackLanguage,ReviewerActorId,ReviewerName,SelfReview)
    VALUES(NEWID(),@SubmissionId,''changes_requested'',@Feedback,@FeedbackLanguage,@actor,@name,@self);
   UPDATE dbo.Articles SET OpenSubmissionId=NULL,UpdatedAt=SYSUTCDATETIME() WHERE Id=@ArticleId;
   UPDATE dbo.ArticleDrafts SET Status=''changes_requested'' WHERE ArticleId=@ArticleId;
   INSERT dbo.ActivityEvents(Id,EventType,Outcome,ActorKind,ActingAccountId,ArticleId,RevisionId,Reason,CorrelationId)
    VALUES(NEWID(),''changes_requested'',''success'',''account'',@user,@ArticleId,@submittedRevision,''completed'',@SubmissionId);
   SELECT @SubmissionId AS id;
   COMMIT; RETURN;
  END;

  -- Autosave: the writer changes exactly the Draft they last saw.
  IF @ExpectedRowVersion IS NULL OR @rowVersion<>@ExpectedRowVersion
   THROW 53309,''Article changed in another tab. Reload before editing.'',1;
  IF @SlugMode IS NULL OR @SlugMode NOT IN (''keep'',''set'',''generate'') THROW 53300,''Invalid article content.'',1;
  -- A slug another Article holds is refused on its own: the rest still saves.
  SET @newSlug=@currentSlug;
  IF @SlugMode=''set''
  BEGIN
   SET @Slug=NULLIF(LTRIM(RTRIM(@Slug)),'''');
   IF @Slug IS NOT NULL AND EXISTS(SELECT 1 FROM dbo.ArticleSlugs WHERE Slug=@Slug AND ArticleId<>@ArticleId)
    SET @slugError=''taken'';
   ELSE SET @newSlug=@Slug;
  END
  ELSE IF @SlugMode=''generate''
  BEGIN
   IF @SlugCandidates IS NULL OR ISJSON(@SlugCandidates)<>1 THROW 53300,''Invalid article content.'',1;
   SELECT TOP(1) @Slug=c.value FROM OPENJSON(@SlugCandidates) c
    WHERE c.type=1 AND NOT EXISTS(SELECT 1 FROM dbo.ArticleSlugs s WHERE s.Slug=CONVERT(varchar(160),c.value) AND s.ArticleId<>@ArticleId)
    ORDER BY CONVERT(int,c.[key]);
   IF @Slug IS NULL SET @slugError=''taken''; ELSE SET @newSlug=@Slug;
  END;
  UPDATE dbo.ArticleDrafts SET
   Title=NULLIF(LTRIM(RTRIM(@Title)),N''''),Summary=NULLIF(LTRIM(RTRIM(@Summary)),N''''),BodyJson=NULLIF(@BodyJson,N''''),
   SeoDescription=NULLIF(LTRIM(RTRIM(@SeoDescription)),N''''),SharingImageUrl=NULLIF(LTRIM(RTRIM(@SharingImageUrl)),N''''),
   SharingImageAlt=NULLIF(LTRIM(RTRIM(@SharingImageAlt)),N''''),Slug=@newSlug,
   Status=''editing'',UpdatedAt=SYSUTCDATETIME(),UpdatedByActorId=@actor
   WHERE ArticleId=@ArticleId;
  -- Any edit withdraws an open Submission: what the Approver would read is no
  -- longer the Draft (app ADR 0002).
  IF @open IS NOT NULL
  BEGIN
   SELECT @submittedRevision=RevisionId FROM dbo.ArticleSubmissions WHERE Id=@open;
   INSERT dbo.ArticleSubmissionWithdrawals(SubmissionId,ArticleId,Reason,WithdrawnByActorId) VALUES(@open,@ArticleId,''edited'',@actor);
   UPDATE dbo.Articles SET OpenSubmissionId=NULL,UpdatedAt=SYSUTCDATETIME() WHERE Id=@ArticleId;
   INSERT dbo.ActivityEvents(Id,EventType,Outcome,ActorKind,ActingAccountId,ArticleId,RevisionId,Reason,CorrelationId)
    VALUES(NEWID(),''article_withdrawn'',''success'',''account'',@user,@ArticleId,@submittedRevision,''completed'',@open);
  END;
  IF NOT EXISTS(SELECT 1 FROM dbo.ArticleDraftContributors WHERE ArticleId=@ArticleId AND ActorId=@actor)
   INSERT dbo.ArticleDraftContributors(ArticleId,ActorId) VALUES(@ArticleId,@actor);
  SELECT @ArticleId AS id,RowVersion AS rowVersion,Slug AS slug,@slugError AS slugError FROM dbo.ArticleDrafts WHERE ArticleId=@ArticleId;
  COMMIT;
 END TRY
 BEGIN CATCH
  IF @@TRANCOUNT>0 ROLLBACK;
  THROW;
 END CATCH
END';
