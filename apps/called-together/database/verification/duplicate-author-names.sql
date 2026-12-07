-- READ-ONLY. #85: run before applying 0016_unique_author_names.sql to a
-- database, such as the hosted demo. Lists Authors whose current Draft or
-- Published names clash under the 0016 rule: trimmed, inner spacing collapsed
-- (tabs, line breaks and no-break spaces count as spaces), case ignored,
-- accents kept. No rows means the migration can run. If any rows appear, the
-- migration would stop; ask the owner before renaming or resetting anything.
-- Works before 0016 exists, so it repeats dbo.AuthorNameKey inline: eight
-- passes collapse any run of up to 256 spaces, beyond the 200-character limit.
SET NOCOUNT ON;
WITH names AS (
 SELECT d.AuthorId,d.DisplayName FROM dbo.AuthorProfileDrafts d
 UNION ALL
 SELECT p.Id,v.DisplayName FROM dbo.Authors p
  JOIN dbo.AuthorProfileRevisions v ON v.AuthorId=p.Id AND v.Id=p.ApprovedProfileRevisionId
), keyed AS (
 SELECT DISTINCT n.AuthorId,
  NULLIF(LTRIM(RTRIM(
   REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(s.Spaced,
    N'  ',N' '),N'  ',N' '),N'  ',N' '),N'  ',N' '),N'  ',N' '),N'  ',N' '),N'  ',N' '),N'  ',N' ')
  )),N'') COLLATE Latin1_General_100_CI_AS AS NameKey
 FROM names n
 CROSS APPLY (SELECT REPLACE(REPLACE(REPLACE(REPLACE(n.DisplayName COLLATE Latin1_General_100_BIN2,
  NCHAR(9),N' '),NCHAR(10),N' '),NCHAR(13),N' '),NCHAR(160),N' ') AS Spaced) s
), clashing AS (
 SELECT NameKey FROM keyed WHERE NameKey IS NOT NULL GROUP BY NameKey HAVING COUNT(DISTINCT AuthorId)>1
)
SELECT c.NameKey AS clashingName,k.AuthorId AS authorId
 FROM clashing c JOIN keyed k ON k.NameKey=c.NameKey
 ORDER BY c.NameKey,k.AuthorId;
