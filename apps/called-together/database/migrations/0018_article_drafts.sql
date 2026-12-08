-- #27, app ADR 0002: one autosaved Draft per Article, as author profiles have
-- since 0012. Writers create Articles and edit their Drafts; submission (#28),
-- approval and publication (#29) come later and keep ArticleRevisions as the
-- unchangeable Approved Versions.
--
-- The Slug is part of the Draft. Articles.Slug becomes the Published slug only:
-- NULL until first publication. dbo.ArticleSlugs holds every Article's current
-- slugs (Draft and Published), so no two Articles share one; an Article's own
-- Draft and Published slug may match.
--
-- dbo.ArticleOperation is a new procedure: the runtime principal needs an
-- owner-reviewed EXECUTE grant on it (database/article-drafts.md).

-- Published slug only, NULL until first publication. The unique constraint,
-- check and listing index that name the column are recreated around the change.
-- Published needs a slug; the reverse (no slug before publication) and "every
-- Article has a Draft" are kept by dbo.ArticleOperation, the only writer of new
-- Articles, not by constraints: unpublishing (#29) decides whether a withdrawn
-- Article keeps its Published slug.
DROP INDEX IX_Articles_PublicListing ON dbo.Articles;
ALTER TABLE dbo.Articles DROP CONSTRAINT UQ_Articles_Slug, CK_Articles_Slug;
ALTER TABLE dbo.Articles ALTER COLUMN Slug varchar(160) COLLATE Latin1_General_100_BIN2 NULL;
ALTER TABLE dbo.Articles ADD
 CONSTRAINT CK_Articles_Slug CHECK (Slug IS NULL OR (DATALENGTH(Slug) BETWEEN 1 AND 160 AND Slug NOT LIKE '%[^a-z0-9-]%' AND LEFT(Slug, 1) <> '-' AND RIGHT(Slug, 1) <> '-' AND Slug NOT LIKE '%--%')),
 CONSTRAINT CK_Articles_PublishedSlug CHECK (PublishedRevisionId IS NULL OR Slug IS NOT NULL);
CREATE UNIQUE INDEX UQ_Articles_Slug ON dbo.Articles(Slug) WHERE Slug IS NOT NULL;
CREATE INDEX IX_Articles_PublicListing ON dbo.Articles(Language, PublishedAt DESC, Id)
 INCLUDE (Slug, PrimaryAuthorId, PublishedRevisionId)
 WHERE ArchivedAt IS NULL AND PublishedRevisionId IS NOT NULL;

-- The one editable working copy of each Article. Every field may be blank while
-- drafting; Submit (#28) checks completeness.
CREATE TABLE dbo.ArticleDrafts (
 ArticleId uniqueidentifier NOT NULL CONSTRAINT PK_ArticleDrafts PRIMARY KEY,
 Title nvarchar(300) NULL,
 Summary nvarchar(2000) NULL,
 BodyJson nvarchar(max) NULL,
 Slug varchar(160) COLLATE Latin1_General_100_BIN2 NULL,
 SeoDescription nvarchar(500) NULL,
 SharingImageUrl nvarchar(2048) NULL,
 SharingImageAlt nvarchar(500) NULL,
 Status varchar(20) COLLATE Latin1_General_100_BIN2 NOT NULL CONSTRAINT CK_ArticleDrafts_Status CHECK (Status IN ('editing','submitted','changes_requested')),
 RowVersion rowversion NOT NULL,
 UpdatedAt datetime2(3) NOT NULL CONSTRAINT DF_ArticleDrafts_Updated DEFAULT SYSUTCDATETIME(),
 UpdatedByActorId uniqueidentifier NULL,
 CONSTRAINT FK_ArticleDrafts_Article FOREIGN KEY(ArticleId) REFERENCES dbo.Articles(Id),
 CONSTRAINT FK_ArticleDrafts_Actor FOREIGN KEY(UpdatedByActorId) REFERENCES dbo.EditorialActors(Id),
 -- 500,000 characters is far beyond a long article; the server checks it first.
 CONSTRAINT CK_ArticleDrafts_Body CHECK (BodyJson IS NULL OR (ISJSON(BodyJson) = 1 AND LEN(BodyJson) <= 500000)),
 CONSTRAINT CK_ArticleDrafts_Slug CHECK (Slug IS NULL OR (DATALENGTH(Slug) BETWEEN 1 AND 160 AND Slug NOT LIKE '%[^a-z0-9-]%' AND LEFT(Slug, 1) <> '-' AND RIGHT(Slug, 1) <> '-' AND Slug NOT LIKE '%--%')),
 CONSTRAINT CK_ArticleDrafts_Image CHECK (SharingImageUrl IS NOT NULL OR SharingImageAlt IS NULL)
);
CREATE INDEX IX_ArticleDrafts_Updated ON dbo.ArticleDrafts(UpdatedAt DESC, ArticleId);

-- Who shaped the Draft since its last approval; counts as authorship for the
-- Self-approval rule (#29). Cleared at approval.
CREATE TABLE dbo.ArticleDraftContributors (
 ArticleId uniqueidentifier NOT NULL,
 ActorId uniqueidentifier NOT NULL,
 CONSTRAINT PK_ArticleDraftContributors PRIMARY KEY(ArticleId, ActorId),
 CONSTRAINT FK_ArticleDraftContributors_Draft FOREIGN KEY(ArticleId) REFERENCES dbo.ArticleDrafts(ArticleId),
 CONSTRAINT FK_ArticleDraftContributors_Actor FOREIGN KEY(ActorId) REFERENCES dbo.EditorialActors(Id)
);

-- Every Article's current slugs. Kept by the triggers below on every write, so
-- a slug held by one Article's Draft or Published Version is refused (53313)
-- for any other, whichever code path writes it.
CREATE TABLE dbo.ArticleSlugs (
 Slug varchar(160) COLLATE Latin1_General_100_BIN2 NOT NULL CONSTRAINT PK_ArticleSlugs PRIMARY KEY,
 ArticleId uniqueidentifier NOT NULL CONSTRAINT FK_ArticleSlugs_Article FOREIGN KEY REFERENCES dbo.Articles(Id),
 INDEX IX_ArticleSlugs_Article (ArticleId)
);
EXEC sys.sp_executesql N'CREATE VIEW dbo.ArticleCurrentSlugs AS
SELECT ArticleId,Slug FROM (
 SELECT d.ArticleId,d.Slug FROM dbo.ArticleDrafts d
 UNION
 SELECT a.Id,a.Slug FROM dbo.Articles a) s
WHERE Slug IS NOT NULL';
-- Existing Articles (app ADR 0002). Nothing wrote articles before this, so only
-- verification fixtures are expected. Each gets a Draft from its latest
-- revision, keeping its slug. A Draft starts in Changes requested only if that
-- revision's latest decision asked for changes; article submissions arrive in
-- #28, so a revision awaiting review is not carried and the Draft starts in
-- Editing. Revisions are not changed. Contributors are the creators of the
-- revisions after the published one.
EXEC sys.sp_executesql N'INSERT dbo.ArticleDrafts(ArticleId,Title,Summary,BodyJson,Slug,SeoDescription,SharingImageUrl,SharingImageAlt,Status,UpdatedAt,UpdatedByActorId)
SELECT a.Id,r.Title,r.Summary,r.BodyJson,a.Slug,r.SeoDescription,r.SharingImageUrl,r.SharingImageAlt,
 CASE WHEN (SELECT TOP(1) d.Decision FROM dbo.ReviewDecisions d WHERE d.RevisionId=r.Id ORDER BY d.DecidedAt DESC,d.Id)=''changes_requested''
  THEN ''changes_requested'' ELSE ''editing'' END,
 COALESCE(r.UpdatedAt,a.UpdatedAt),r.CreatedByActorId
FROM dbo.Articles a
OUTER APPLY (SELECT TOP(1) * FROM dbo.ArticleRevisions x WHERE x.ArticleId=a.Id ORDER BY x.RevisionNumber DESC) r';
EXEC sys.sp_executesql N'INSERT dbo.ArticleDraftContributors(ArticleId,ActorId)
SELECT DISTINCT r.ArticleId,r.CreatedByActorId FROM dbo.ArticleRevisions r JOIN dbo.Articles a ON a.Id=r.ArticleId
WHERE r.RevisionNumber>ISNULL((SELECT p.RevisionNumber FROM dbo.ArticleRevisions p WHERE p.Id=a.PublishedRevisionId),0)';
EXEC sys.sp_executesql N'UPDATE dbo.Articles SET Slug=NULL WHERE PublishedRevisionId IS NULL AND Slug IS NOT NULL';
EXEC sys.sp_executesql N'INSERT dbo.ArticleSlugs(Slug,ArticleId) SELECT Slug,ArticleId FROM dbo.ArticleCurrentSlugs GROUP BY Slug,ArticleId';

-- From here on, every write keeps dbo.ArticleSlugs current.
DECLARE @claim nvarchar(max)=N'
 DECLARE @slugs TABLE(ArticleId uniqueidentifier NOT NULL,Slug varchar(160) COLLATE Latin1_General_100_BIN2 NOT NULL);
 INSERT @slugs SELECT s.ArticleId,s.Slug FROM dbo.ArticleCurrentSlugs s JOIN @articles a ON a.Id=s.ArticleId;
 IF EXISTS(SELECT 1 FROM @slugs n JOIN dbo.ArticleSlugs c ON c.Slug=n.Slug
   WHERE c.ArticleId NOT IN (SELECT Id FROM @articles))
  OR EXISTS(SELECT 1 FROM @slugs GROUP BY Slug HAVING COUNT(DISTINCT ArticleId)>1)
  THROW 53313,''Another article already uses this address.'',1;
 DELETE dbo.ArticleSlugs WHERE ArticleId IN (SELECT Id FROM @articles);
 INSERT dbo.ArticleSlugs(Slug,ArticleId) SELECT Slug,ArticleId FROM @slugs GROUP BY Slug,ArticleId;
END';
DECLARE @trigger nvarchar(max)=N'CREATE TRIGGER dbo.ArticleDrafts_Slugs ON dbo.ArticleDrafts AFTER INSERT,UPDATE,DELETE AS
BEGIN
 SET NOCOUNT ON;
 -- Content and status updates leave the slug alone.
 IF EXISTS(SELECT 1 FROM inserted) AND EXISTS(SELECT 1 FROM deleted) AND NOT UPDATE(Slug) RETURN;
 DECLARE @articles TABLE(Id uniqueidentifier PRIMARY KEY);
 INSERT @articles SELECT ArticleId FROM inserted UNION SELECT ArticleId FROM deleted;
 IF NOT EXISTS(SELECT 1 FROM @articles) RETURN;'+@claim;
EXEC sys.sp_executesql @trigger;
SET @trigger=N'CREATE TRIGGER dbo.Articles_Slugs ON dbo.Articles AFTER INSERT,UPDATE AS
BEGIN
 SET NOCOUNT ON;
 -- Publication changes the Published slug; other columns are not slugs.
 IF EXISTS(SELECT 1 FROM deleted) AND NOT UPDATE(Slug) RETURN;
 DECLARE @articles TABLE(Id uniqueidentifier PRIMARY KEY);
 INSERT @articles SELECT Id FROM inserted;
 IF NOT EXISTS(SELECT 1 FROM @articles) RETURN;'+@claim;
EXEC sys.sp_executesql @trigger;

-- article_created names the Article but no revision: a new Article has none.
-- The other types and targets are unchanged from 0017.
ALTER TABLE dbo.ActivityEvents DROP CONSTRAINT CK_ActivityEvents_Target;
EXEC sys.sp_executesql N'ALTER TABLE dbo.ActivityEvents ADD
 CONSTRAINT CK_ActivityEvents_Target CHECK (
  (EventType=''article_created''
   AND ArticleId IS NOT NULL AND AuthorId IS NULL AND ProfileRevisionId IS NULL)
  OR (EventType IN (''article_edited'',''article_archived'',''article_submitted'',''changes_requested'',''article_approved'',''article_published'',''article_unpublished'')
   AND ArticleId IS NOT NULL AND RevisionId IS NOT NULL AND AuthorId IS NULL AND ProfileRevisionId IS NULL)
  OR (EventType IN (''profile_saved'',''profile_submitted'',''profile_changes_requested'',''profile_approved'',''profile_withdrawn'',''profile_copied_to_draft'')
   AND AuthorId IS NOT NULL AND ProfileRevisionId IS NOT NULL AND ArticleId IS NULL AND RevisionId IS NULL)
  OR (EventType=''author_added''
   AND AuthorId IS NOT NULL AND ProfileRevisionId IS NULL AND ArticleId IS NULL AND RevisionId IS NULL AND TargetAccountId IS NULL)
  OR (EventType NOT IN (''article_created'',''article_edited'',''article_archived'',''article_submitted'',''changes_requested'',''article_approved'',''article_published'',''article_unpublished'',
   ''profile_saved'',''profile_submitted'',''profile_changes_requested'',''profile_approved'',''profile_withdrawn'',''profile_copied_to_draft'',''author_added'')
   AND AuthorId IS NULL AND ProfileRevisionId IS NULL AND (EventType=''auth_cutover'' OR TargetAccountId IS NOT NULL)))';

EXEC sys.sp_executesql N'CREATE PROCEDURE dbo.ArticleOperation
 @SessionId nvarchar(36), @Action varchar(20), @ArticleId uniqueidentifier=NULL,
 @Language varchar(2)=NULL, @AuthorId uniqueidentifier=NULL, @ExpectedRowVersion binary(8)=NULL,
 @Title nvarchar(300)=NULL, @Summary nvarchar(2000)=NULL, @BodyJson nvarchar(max)=NULL,
 @SeoDescription nvarchar(500)=NULL, @SharingImageUrl nvarchar(2048)=NULL, @SharingImageAlt nvarchar(500)=NULL,
 @SlugMode varchar(10)=NULL, @Slug varchar(160)=NULL, @SlugCandidates nvarchar(max)=NULL,
 @Query nvarchar(200)=NULL, @Page int=NULL
AS
BEGIN
 SET NOCOUNT ON; SET XACT_ABORT ON;
 BEGIN TRANSACTION;
 BEGIN TRY
  DECLARE @lock int,@actor uniqueidentifier,@user nvarchar(36),@writer bit=0,@admin bit=0,
   @rowVersion binary(8),@currentSlug varchar(160),@newSlug varchar(160),@slugError varchar(10);
  -- Same lock as profile edits and account role changes: a role change cannot
  -- interleave with a write it forbids, and two saves of one Draft cannot both
  -- pass the token check. Saves queue behind each other for milliseconds; a
  -- wait over 5 seconds returns 53503 and the editor retries.
  EXEC @lock=sys.sp_getapplock @Resource=N''CalledTogether:accounts:administration'',@LockMode=''Exclusive'',@LockOwner=''Transaction'',@LockTimeout=5000;
  IF @lock<0 THROW 53503,''Articles are busy. Try again.'',1;
  SELECT @actor=u.actorId,@user=u.id FROM dbo.AuthSessions s JOIN dbo.AuthUsers u ON u.id=s.userId
   WHERE s.id=@SessionId AND s.expiresAt>SYSUTCDATETIME() AND u.disabled=0 AND u.activatedAt IS NOT NULL AND u.emailVerified=1
    AND EXISTS(SELECT 1 FROM dbo.AuthInvitations i WHERE i.UserId=u.id AND i.AcceptedAt IS NOT NULL);
  IF @actor IS NULL THROW 53303,''Editorial access required.'',1;
  IF EXISTS(SELECT 1 FROM dbo.AuthRoleAssignments WHERE UserId=@user AND Role=''Writer'') SET @writer=1;
  IF EXISTS(SELECT 1 FROM dbo.AuthRoleAssignments WHERE UserId=@user AND Role=''Administrator'') SET @admin=1;
  IF @Action IS NULL OR @Action NOT IN (''create'',''read'',''autosave'',''search'') THROW 53300,''Invalid article operation.'',1;
  -- Administrator alone cannot write; every action here is a Writer action.
  IF @writer=0 THROW 53303,''Writer access required.'',1;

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

  -- Read and autosave: the Author''s Account owns the Article; an Administrator
  -- who is also a Writer may edit any Article.
  IF @ArticleId IS NULL OR NOT EXISTS(SELECT 1 FROM dbo.Articles a JOIN dbo.Authors au ON au.Id=a.PrimaryAuthorId
    WHERE a.Id=@ArticleId AND a.ArchivedAt IS NULL AND (au.ActorId=@actor OR @admin=1))
   THROW 53303,''Article access denied.'',1;

  IF @Action=''read''
  BEGIN
   SELECT a.Id AS id,a.Language AS language,au.Id AS authorId,n.Name AS authorName,
    CASE WHEN au.ActorId IS NULL THEN 1 ELSE 0 END AS guest,CASE WHEN au.ActorId=@actor THEN 1 ELSE 0 END AS ownArticle,
    YEAR(a.CreatedAt) AS createdYear,d.Title AS title,d.Summary AS summary,d.BodyJson AS bodyJson,d.Slug AS slug,
    d.SeoDescription AS seoDescription,d.SharingImageUrl AS sharingImageUrl,d.SharingImageAlt AS sharingImageAlt,
    d.Status AS status,d.RowVersion AS rowVersion,d.UpdatedAt AS updatedAt,
    a.Slug AS publishedSlug,p.Title AS publishedTitle,a.PublishedAt AS publishedAt
    FROM dbo.Articles a JOIN dbo.ArticleDrafts d ON d.ArticleId=a.Id JOIN dbo.Authors au ON au.Id=a.PrimaryAuthorId
    LEFT JOIN dbo.ArticleRevisions p ON p.ArticleId=a.Id AND p.Id=a.PublishedRevisionId
    LEFT JOIN dbo.AuthorProfileDrafts ad ON ad.AuthorId=au.Id
    LEFT JOIN dbo.AuthorProfileRevisions av ON av.AuthorId=au.Id AND av.Id=au.ApprovedProfileRevisionId
    CROSS APPLY (SELECT COALESCE(ad.DisplayName,av.DisplayName,N'''') AS Name) n
    WHERE a.Id=@ArticleId;
   COMMIT; RETURN;
  END;

  -- Autosave: the writer changes exactly the Draft they last saw.
  SELECT @rowVersion=RowVersion,@currentSlug=Slug FROM dbo.ArticleDrafts WHERE ArticleId=@ArticleId;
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
   -- Editing returns a Draft to Editing; withdrawing an open Submission arrives with #28.
   Status=''editing'',UpdatedAt=SYSUTCDATETIME(),UpdatedByActorId=@actor
   WHERE ArticleId=@ArticleId;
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
