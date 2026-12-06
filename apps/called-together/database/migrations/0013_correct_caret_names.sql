-- #67: data correction. The demo Administrator was bootstrapped with a display
-- name whose cmd.exe escape carets were stored as part of it (^Eric^ Crews^).
-- Bootstrap now refuses carets, so a caret in a stored person name is always
-- this defect. Remove carets from the account name, its editorial actor and the
-- name copies recorded in profile history. History tables stay append-only: their
-- immutability triggers are disabled only for these UPDATEs, inside this
-- migration transaction, and re-enabled before it commits. Only name columns
-- change; content, times and decisions are untouched. The migration history row
-- is the record of this correction. No-op where no name contains a caret.
UPDATE dbo.AuthUsers SET name=LTRIM(RTRIM(REPLACE(name,N'^',N''))) WHERE name LIKE N'%^%';
UPDATE dbo.EditorialActors SET DisplayName=LTRIM(RTRIM(REPLACE(DisplayName,N'^',N''))),UpdatedAt=SYSUTCDATETIME()
 WHERE DisplayName LIKE N'%^%';

DISABLE TRIGGER dbo.AuthorProfileRevisions_Immutable ON dbo.AuthorProfileRevisions;
UPDATE dbo.AuthorProfileRevisions SET SavedByName=LTRIM(RTRIM(REPLACE(SavedByName,N'^',N''))) WHERE SavedByName LIKE N'%^%';
ENABLE TRIGGER dbo.AuthorProfileRevisions_Immutable ON dbo.AuthorProfileRevisions;

DISABLE TRIGGER dbo.AuthorProfileSubmissions_Immutable ON dbo.AuthorProfileSubmissions;
UPDATE dbo.AuthorProfileSubmissions SET SubmittedByName=LTRIM(RTRIM(REPLACE(SubmittedByName,N'^',N''))) WHERE SubmittedByName LIKE N'%^%';
ENABLE TRIGGER dbo.AuthorProfileSubmissions_Immutable ON dbo.AuthorProfileSubmissions;

DISABLE TRIGGER dbo.AuthorProfileReviewDecisions_Immutable ON dbo.AuthorProfileReviewDecisions;
UPDATE dbo.AuthorProfileReviewDecisions SET ReviewerName=LTRIM(RTRIM(REPLACE(ReviewerName,N'^',N''))) WHERE ReviewerName LIKE N'%^%';
ENABLE TRIGGER dbo.AuthorProfileReviewDecisions_Immutable ON dbo.AuthorProfileReviewDecisions;
