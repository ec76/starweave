-- #67: data correction. The demo Administrator was bootstrapped with a display
-- name whose cmd.exe escape carets were stored as part of it. Only the exact
-- confirmed value ^Eric^ Crews^ (binary comparison) becomes Eric Crews, on the
-- account and editorial actor that carry it and on the history rows those
-- actors recorded. Other names, including other names with carets, are
-- untouched. History tables stay append-only: their immutability triggers are
-- disabled only for these UPDATEs, inside this migration transaction, and
-- re-enabled before it commits. Only name columns change; content, times and
-- decisions are untouched. The migration history row is the record of this
-- correction. No-op where the value does not occur.
DECLARE @wrong nvarchar(200)=N'^Eric^ Crews^',@right nvarchar(200)=N'Eric Crews';
DECLARE @actors TABLE(Id uniqueidentifier PRIMARY KEY);
INSERT @actors(Id)
 SELECT actorId FROM dbo.AuthUsers WHERE actorId IS NOT NULL AND name COLLATE Latin1_General_100_BIN2=@wrong
 UNION SELECT Id FROM dbo.EditorialActors WHERE DisplayName COLLATE Latin1_General_100_BIN2=@wrong;

UPDATE dbo.AuthUsers SET name=@right WHERE name COLLATE Latin1_General_100_BIN2=@wrong;
UPDATE dbo.EditorialActors SET DisplayName=@right
 WHERE DisplayName COLLATE Latin1_General_100_BIN2=@wrong AND Id IN (SELECT Id FROM @actors);

DISABLE TRIGGER dbo.AuthorProfileRevisions_Immutable ON dbo.AuthorProfileRevisions;
UPDATE dbo.AuthorProfileRevisions SET SavedByName=@right
 WHERE SavedByName COLLATE Latin1_General_100_BIN2=@wrong AND SavedByActorId IN (SELECT Id FROM @actors);
ENABLE TRIGGER dbo.AuthorProfileRevisions_Immutable ON dbo.AuthorProfileRevisions;

DISABLE TRIGGER dbo.AuthorProfileSubmissions_Immutable ON dbo.AuthorProfileSubmissions;
UPDATE dbo.AuthorProfileSubmissions SET SubmittedByName=@right
 WHERE SubmittedByName COLLATE Latin1_General_100_BIN2=@wrong AND SubmittedByActorId IN (SELECT Id FROM @actors);
ENABLE TRIGGER dbo.AuthorProfileSubmissions_Immutable ON dbo.AuthorProfileSubmissions;

DISABLE TRIGGER dbo.AuthorProfileReviewDecisions_Immutable ON dbo.AuthorProfileReviewDecisions;
UPDATE dbo.AuthorProfileReviewDecisions SET ReviewerName=@right
 WHERE ReviewerName COLLATE Latin1_General_100_BIN2=@wrong AND ReviewerActorId IN (SELECT Id FROM @actors);
ENABLE TRIGGER dbo.AuthorProfileReviewDecisions_Immutable ON dbo.AuthorProfileReviewDecisions;
