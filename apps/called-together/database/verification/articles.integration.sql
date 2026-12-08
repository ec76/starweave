-- OPT-IN ONLY (#27). Run on a dedicated, migrated disposable database with no
-- Article Drafts yet: an empty one, or one where only profiles.integration.sql
-- has run. This fixture COMMITS fictional accounts/content so rejected
-- operations can roll back independently. Retain the database for inspection;
-- never run live.
DECLARE @expected sysname=CONVERT(sysname,SESSION_CONTEXT(N'CalledTogetherVerificationDatabase'));
IF @expected IS NULL OR DB_NAME() COLLATE Latin1_General_100_BIN2<>@expected COLLATE Latin1_General_100_BIN2
 OR RIGHT(DB_NAME(),15)<>N'_migration_test' OR DB_NAME()=N'sqldb-called-together-dev'
 THROW 53600,'Select the exact dedicated disposable database.',1;
IF @@TRANCOUNT<>0 OR (@@OPTIONS & 2)=2 THROW 53600,'Use a clean autocommit session.',1;
IF EXISTS(SELECT 1 FROM dbo.ArticleDrafts) OR EXISTS(SELECT 1 FROM dbo.ArticleSlugs s WHERE s.Slug IN ('spring-appeal','winter-appeal'))
 THROW 53600,'Verification requires a database without Article Drafts.',1;
SET NOCOUNT ON;
-- Fictional staff for every role combination: 1 Writer, 2 Approver, 4 Administrator.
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

DECLARE @writer nvarchar(36),@writerSession nvarchar(36),@otherSession nvarchar(36),@adminWriterSession nvarchar(36),
 @adminSession nvarchar(36),@approverSession nvarchar(36),@writerAuthor uniqueidentifier,@otherAuthor uniqueidentifier,
 @guest uniqueidentifier,@article uniqueidentifier,@second uniqueidentifier,@token binary(8),@stale binary(8);
DECLARE @created TABLE(id uniqueidentifier,rowVersion binary(8));
DECLARE @saved TABLE(n int IDENTITY,id uniqueidentifier,rowVersion binary(8),slug varchar(160),slugError varchar(10));
DECLARE @found TABLE(id uniqueidentifier,language varchar(2),title nvarchar(300),publishedTitle nvarchar(300),slug varchar(160),
 publishedSlug varchar(160),authorName nvarchar(200),guest bit,status varchar(20),updatedAt datetime2(3),publishedAt datetime2(3),hasMore bit);
SELECT @writer=id,@writerSession=sessionId FROM @people WHERE mask=1;
SELECT @otherSession=sessionId FROM @people WHERE mask=3;
SELECT @adminWriterSession=sessionId FROM @people WHERE mask=5;
SELECT @adminSession=sessionId FROM @people WHERE mask=4;
SELECT @approverSession=sessionId FROM @people WHERE mask=2;

-- A Writer needs an Author Profile Draft before creating an Article.
BEGIN TRY
 EXEC dbo.ArticleOperation @SessionId=@writerSession,@Action='create',@Language='en';
 THROW 53601,'An Article was created without an Author Profile.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53312 THROW; END CATCH;
-- Naming their own Author is refused the same way while it has no profile Draft.
DECLARE @bareAuthor uniqueidentifier=NEWID();
BEGIN TRANSACTION;
INSERT dbo.Authors(Id,Slug,DisplayName,ActorId) VALUES(@bareAuthor,'fictional-bare-author',N'Fictional bare author',CONVERT(uniqueidentifier,@writer));
BEGIN TRY
 EXEC dbo.ArticleOperation @SessionId=@writerSession,@Action='create',@Language='en',@AuthorId=@bareAuthor;
 THROW 53626,'An Article credited an Author without a profile Draft.',1;
END TRY BEGIN CATCH
 IF @@TRANCOUNT>0 ROLLBACK;
 IF ERROR_NUMBER()<>53312 THROW;
END CATCH;
IF @@TRANCOUNT>0 ROLLBACK;
EXEC dbo.AuthorProfileOperation @SessionId=@writerSession,@Action='autosave',@DisplayName=N'María López';
SELECT @writerAuthor=Id FROM dbo.Authors WHERE ActorId=CONVERT(uniqueidentifier,@writer);
EXEC dbo.AuthorProfileOperation @SessionId=@otherSession,@Action='autosave',@DisplayName=N'Other Writer';
SELECT @otherAuthor=a.Id FROM dbo.Authors a JOIN @people p ON a.ActorId=CONVERT(uniqueidentifier,p.id) WHERE p.mask=3;

-- Administrator alone, and Approver alone, cannot write.
BEGIN TRY
 EXEC dbo.ArticleOperation @SessionId=@adminSession,@Action='create',@Language='en',@AuthorId=@writerAuthor;
 THROW 53602,'An Administrator without Writer created an Article.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53303 THROW; END CATCH;
BEGIN TRY
 EXEC dbo.ArticleOperation @SessionId=@approverSession,@Action='create',@Language='en';
 THROW 53603,'An Approver without Writer created an Article.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53303 THROW; END CATCH;
BEGIN TRY
 EXEC dbo.ArticleOperation @SessionId=@writerSession,@Action='create',@Language='fr';
 THROW 53604,'An unsupported language was accepted.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53300 THROW; END CATCH;

-- Create: an empty Draft in Editing, no published slug, the creator as contributor,
-- an article_created event with no revision.
INSERT @created EXEC dbo.ArticleOperation @SessionId=@writerSession,@Action='create',@Language='es';
SELECT @article=id,@token=rowVersion FROM @created;
IF NOT EXISTS(SELECT 1 FROM dbo.Articles WHERE Id=@article AND PrimaryAuthorId=@writerAuthor AND Language='es' AND Slug IS NULL AND PublishedRevisionId IS NULL)
 OR NOT EXISTS(SELECT 1 FROM dbo.ArticleDrafts WHERE ArticleId=@article AND Title IS NULL AND Slug IS NULL AND Status='editing' AND RowVersion=@token)
 OR NOT EXISTS(SELECT 1 FROM dbo.ArticleDraftContributors WHERE ArticleId=@article AND ActorId=CONVERT(uniqueidentifier,@writer))
 OR NOT EXISTS(SELECT 1 FROM dbo.ActivityEvents WHERE EventType='article_created' AND ArticleId=@article AND RevisionId IS NULL AND ActingAccountId=@writer)
 OR EXISTS(SELECT 1 FROM dbo.ArticleRevisions WHERE ArticleId=@article)
 THROW 53605,'Create did not make exactly an empty Draft with a creation event.',1;

-- A Writer cannot credit another Author, Guest Authors included; an
-- Administrator who is also a Writer can.
EXEC dbo.AuthorProfileOperation @SessionId=@adminWriterSession,@Action='add_author',@DisplayName=N'Fictional Guest';
SELECT @guest=AuthorId FROM dbo.AuthorProfileDrafts WHERE DisplayName=N'Fictional Guest';
BEGIN TRY
 EXEC dbo.ArticleOperation @SessionId=@writerSession,@Action='create',@Language='en',@AuthorId=@guest;
 THROW 53606,'A Writer credited a Guest Author.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53303 THROW; END CATCH;
DELETE @created;
INSERT @created EXEC dbo.ArticleOperation @SessionId=@adminWriterSession,@Action='create',@Language='en',@AuthorId=@guest;
INSERT @created EXEC dbo.ArticleOperation @SessionId=@adminWriterSession,@Action='create',@Language='en',@AuthorId=@writerAuthor;
IF (SELECT COUNT(*) FROM dbo.Articles WHERE PrimaryAuthorId IN (@guest,@writerAuthor))<>3
 THROW 53607,'An Administrator who is also a Writer could not credit another Author.',1;
SELECT @second=a.Id FROM dbo.Articles a JOIN @created c ON c.id=a.Id WHERE a.PrimaryAuthorId=@writerAuthor;

-- Ownership: another Writer can neither read nor edit; the owner and an
-- Administrator who is also a Writer can.
BEGIN TRY
 EXEC dbo.ArticleOperation @SessionId=@otherSession,@Action='read',@ArticleId=@article;
 THROW 53608,'Another Writer read a Draft they do not own.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53303 THROW; END CATCH;
BEGIN TRY
 EXEC dbo.ArticleOperation @SessionId=@otherSession,@Action='autosave',@ArticleId=@article,@ExpectedRowVersion=@token,@SlugMode='keep',@Title=N'HIJACK';
 THROW 53609,'Another Writer edited a Draft they do not own.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53303 THROW; END CATCH;
EXEC dbo.ArticleOperation @SessionId=@adminWriterSession,@Action='read',@ArticleId=@article;

-- Autosave with the token last seen; a stale tab is refused and changes nothing.
INSERT @saved(id,rowVersion,slug,slugError) EXEC dbo.ArticleOperation @SessionId=@writerSession,@Action='autosave',@ArticleId=@article,
 @ExpectedRowVersion=@token,@Title=N'  Spring appeal ',@Summary=N'A summary',@BodyJson=N'{"version":1,"format":"called-together.rich-text","content":{"type":"doc","content":[]}}',
 @SlugMode='generate',@SlugCandidates=N'["spring-appeal","spring-appeal-maria-lopez"]';
SELECT @stale=@token;
SELECT @token=rowVersion FROM @saved WHERE n=1;
IF NOT EXISTS(SELECT 1 FROM @saved WHERE n=1 AND slug='spring-appeal' AND slugError IS NULL)
 OR NOT EXISTS(SELECT 1 FROM dbo.ArticleDrafts WHERE ArticleId=@article AND Title=N'Spring appeal' AND Slug='spring-appeal' AND RowVersion=@token)
 OR NOT EXISTS(SELECT 1 FROM dbo.ArticleSlugs WHERE Slug='spring-appeal' AND ArticleId=@article)
 OR EXISTS(SELECT 1 FROM dbo.ActivityEvents WHERE ArticleId=@article AND EventType<>'article_created')
 THROW 53610,'Autosave did not save the trimmed Draft and the first free slug, without events.',1;
BEGIN TRY
 EXEC dbo.ArticleOperation @SessionId=@writerSession,@Action='autosave',@ArticleId=@article,@ExpectedRowVersion=@stale,@SlugMode='keep',@Title=N'STALE';
 THROW 53611,'A stale token overwrote the Draft.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53309 THROW; END CATCH;
BEGIN TRY
 EXEC dbo.ArticleOperation @SessionId=@writerSession,@Action='autosave',@ArticleId=@article,@SlugMode='keep',@Title=N'TOKENLESS';
 THROW 53612,'A tokenless autosave overwrote the Draft.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53309 THROW; END CATCH;
IF EXISTS(SELECT 1 FROM dbo.ArticleDrafts WHERE ArticleId=@article AND Title<>N'Spring appeal')
 THROW 53613,'A refused autosave changed the Draft.',1;

-- A second Article with the same title gets the next candidate. A typed slug
-- another Article holds is refused alone: the rest of the Draft still saves.
DECLARE @secondToken binary(8)=(SELECT RowVersion FROM dbo.ArticleDrafts WHERE ArticleId=@second);
INSERT @saved(id,rowVersion,slug,slugError) EXEC dbo.ArticleOperation @SessionId=@writerSession,@Action='autosave',@ArticleId=@second,
 @ExpectedRowVersion=@secondToken,@Title=N'Spring appeal',@SlugMode='generate',@SlugCandidates=N'["spring-appeal","spring-appeal-maria-lopez"]';
SELECT @secondToken=rowVersion FROM @saved WHERE n=2;
IF NOT EXISTS(SELECT 1 FROM @saved WHERE n=2 AND slug='spring-appeal-maria-lopez' AND slugError IS NULL)
 THROW 53614,'Generation did not skip a slug another Article holds.',1;
INSERT @saved(id,rowVersion,slug,slugError) EXEC dbo.ArticleOperation @SessionId=@writerSession,@Action='autosave',@ArticleId=@second,
 @ExpectedRowVersion=@secondToken,@Title=N'Spring appeal, again',@SlugMode='set',@Slug='spring-appeal';
SELECT @secondToken=rowVersion FROM @saved WHERE n=3;
IF NOT EXISTS(SELECT 1 FROM @saved WHERE n=3 AND slug='spring-appeal-maria-lopez' AND slugError='taken')
 OR NOT EXISTS(SELECT 1 FROM dbo.ArticleDrafts WHERE ArticleId=@second AND Title=N'Spring appeal, again' AND Slug='spring-appeal-maria-lopez')
 THROW 53615,'A taken slug was not refused alone.',1;
-- Every candidate taken: the slug stays, reported as taken.
INSERT @saved(id,rowVersion,slug,slugError) EXEC dbo.ArticleOperation @SessionId=@writerSession,@Action='autosave',@ArticleId=@second,
 @ExpectedRowVersion=@secondToken,@Title=N'Spring appeal, again',@SlugMode='generate',@SlugCandidates=N'["spring-appeal"]';
SELECT @secondToken=rowVersion FROM @saved WHERE n=4;
IF NOT EXISTS(SELECT 1 FROM @saved WHERE n=4 AND slug='spring-appeal-maria-lopez' AND slugError='taken')
 THROW 53616,'Generation without a free candidate changed the slug.',1;
-- The trigger refuses a duplicate written outside the procedure.
BEGIN TRY
 UPDATE dbo.ArticleDrafts SET Slug='spring-appeal' WHERE ArticleId=@second;
 THROW 53617,'Two Drafts hold one slug.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53313 THROW; END CATCH;

-- A published slug stays held while the Draft's slug changes: simulate the
-- publication #29 will perform, then move the first Draft to a new slug. The
-- public view credits only an approved Author Profile, so approve it first.
DECLARE @profileToken binary(8)=(SELECT RowVersion FROM dbo.AuthorProfileDrafts WHERE AuthorId=@writerAuthor),
 @profileSubmission uniqueidentifier,@profileRevision uniqueidentifier;
EXEC dbo.AuthorProfileOperation @SessionId=@writerSession,@Action='submit',@ProfileId=@writerAuthor,@ExpectedRowVersion=@profileToken;
SELECT @profileSubmission=OpenProfileSubmissionId,@profileRevision=LatestProfileRevisionId FROM dbo.Authors WHERE Id=@writerAuthor;
EXEC dbo.AuthorProfileOperation @SessionId=@approverSession,@Action='approve',@ProfileId=@writerAuthor,@SubmissionId=@profileSubmission,@ExpectedRevisionId=@profileRevision;
DECLARE @revision uniqueidentifier=NEWID();
INSERT dbo.ArticleRevisions(Id,ArticleId,RevisionNumber,Title,Summary,BodyJson,CreatedByActorId,Status,SubmittedByActorId,SubmittedAt)
 VALUES(@revision,@article,1,N'Published spring appeal',N'A summary',N'{"version":1,"format":"called-together.rich-text","content":{"type":"doc","content":[]}}',
  CONVERT(uniqueidentifier,@writer),'approved',CONVERT(uniqueidentifier,@writer),SYSUTCDATETIME());
UPDATE dbo.Articles SET Slug='spring-appeal',PublishedRevisionId=@revision,FirstPublishedAt=SYSUTCDATETIME(),PublishedAt=SYSUTCDATETIME() WHERE Id=@article;
INSERT @saved(id,rowVersion,slug,slugError) EXEC dbo.ArticleOperation @SessionId=@writerSession,@Action='autosave',@ArticleId=@article,
 @ExpectedRowVersion=@token,@Title=N'Winter appeal',@SlugMode='set',@Slug='winter-appeal';
SELECT @token=rowVersion FROM @saved WHERE n=5;
INSERT @saved(id,rowVersion,slug,slugError) EXEC dbo.ArticleOperation @SessionId=@writerSession,@Action='autosave',@ArticleId=@second,
 @ExpectedRowVersion=@secondToken,@Title=N'Spring appeal, again',@SlugMode='set',@Slug='spring-appeal';
SELECT @secondToken=rowVersion FROM @saved WHERE n=6;
IF NOT EXISTS(SELECT 1 FROM @saved WHERE n=5 AND slug='winter-appeal' AND slugError IS NULL)
 OR NOT EXISTS(SELECT 1 FROM @saved WHERE n=6 AND slugError='taken')
 OR (SELECT COUNT(*) FROM dbo.ArticleSlugs WHERE ArticleId=@article)<>2
 THROW 53618,'A published slug was released by a Draft slug change.',1;
-- The public view shows the Published Version, never the Draft.
IF NOT EXISTS(SELECT 1 FROM dbo.PublicArticles WHERE ArticleId=@article AND Slug='spring-appeal' AND Title=N'Published spring appeal')
 OR EXISTS(SELECT 1 FROM dbo.PublicArticles p JOIN dbo.ArticleDrafts d ON d.ArticleId=p.ArticleId WHERE p.ArticleId<>@article OR p.Title=N'Winter appeal')
 THROW 53619,'Draft content reached the public view.',1;
-- Clearing a Draft slug frees it for another Article.
INSERT @saved(id,rowVersion,slug,slugError) EXEC dbo.ArticleOperation @SessionId=@writerSession,@Action='autosave',@ArticleId=@article,
 @ExpectedRowVersion=@token,@Title=N'Winter appeal',@SlugMode='set',@Slug=NULL;
SELECT @token=rowVersion FROM @saved WHERE n=7;
INSERT @saved(id,rowVersion,slug,slugError) EXEC dbo.ArticleOperation @SessionId=@writerSession,@Action='autosave',@ArticleId=@second,
 @ExpectedRowVersion=@secondToken,@Title=N'Spring appeal, again',@SlugMode='set',@Slug='winter-appeal';
IF NOT EXISTS(SELECT 1 FROM @saved WHERE n=8 AND slug='winter-appeal' AND slugError IS NULL)
 THROW 53620,'A cleared Draft slug stayed reserved.',1;

-- Search: Writers find their own Articles by Draft or Published title, slug or
-- Author name (Draft or approved); other Writers find none of them; an
-- Administrator who is also a Writer finds all. The Writer's Draft name now
-- differs from the approved one.
SET @profileToken=(SELECT RowVersion FROM dbo.AuthorProfileDrafts WHERE AuthorId=@writerAuthor);
EXEC dbo.AuthorProfileOperation @SessionId=@writerSession,@Action='autosave',@ProfileId=@writerAuthor,@ExpectedRowVersion=@profileToken,@DisplayName=N'M. López';
INSERT @found EXEC dbo.ArticleOperation @SessionId=@writerSession,@Action='search',@Query=N'published spring';
IF (SELECT COUNT(*) FROM @found)<>1 OR NOT EXISTS(SELECT 1 FROM @found WHERE id=@article AND title=N'Winter appeal' AND publishedTitle=N'Published spring appeal')
 THROW 53621,'Search did not match the Published title.',1;
DELETE @found;
INSERT @found EXEC dbo.ArticleOperation @SessionId=@writerSession,@Action='search',@Query=N'MARÍA';
IF (SELECT COUNT(*) FROM @found)<>2 THROW 53622,'Search by the approved Author name did not find the Writer''s Articles.',1;
DELETE @found;
INSERT @found EXEC dbo.ArticleOperation @SessionId=@writerSession,@Action='search',@Query=N'm. lópez';
IF (SELECT COUNT(*) FROM @found)<>2 THROW 53627,'Search by the Draft Author name did not find the Writer''s Articles.',1;
DELETE @found;
INSERT @found EXEC dbo.ArticleOperation @SessionId=@otherSession,@Action='search',@Query=N'';
IF EXISTS(SELECT 1 FROM @found) THROW 53623,'A Writer found Articles they do not own.',1;
DELETE @found;
INSERT @found EXEC dbo.ArticleOperation @SessionId=@adminWriterSession,@Action='search',@Query=N'';
IF (SELECT COUNT(*) FROM @found)<>3 OR NOT EXISTS(SELECT 1 FROM @found WHERE guest=1)
 THROW 53624,'An Administrator who is also a Writer did not find every Article.',1;

-- Archived Articles cannot be opened.
UPDATE dbo.Articles SET ArchivedAt=SYSUTCDATETIME() WHERE Id=@second;
BEGIN TRY
 EXEC dbo.ArticleOperation @SessionId=@writerSession,@Action='read',@ArticleId=@second;
 THROW 53625,'An archived Article was opened.',1;
END TRY BEGIN CATCH IF ERROR_NUMBER()<>53303 THROW; END CATCH;
PRINT 'Article draft verification passed.';
