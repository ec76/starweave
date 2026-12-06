-- Apply an edited role set under the same lock and transaction as other account actions.
EXEC sys.sp_executesql N'CREATE OR ALTER PROCEDURE dbo.AuthManageAccount
 @SessionId nvarchar(36),@Action varchar(30),@TargetId nvarchar(36)=NULL,
 @Email nvarchar(254)=NULL,@Name nvarchar(200)=NULL,@Role varchar(20)=NULL,
 @Roles nvarchar(100)=NULL,@ExpectedRoles nvarchar(100)=NULL
AS
BEGIN
 SET NOCOUNT ON; SET XACT_ABORT ON;
 BEGIN TRANSACTION;
 BEGIN TRY
  DECLARE @lock int,@actor nvarchar(36),@now datetime2(3)=SYSUTCDATETIME(),@event varchar(40),@correlation uniqueidentifier=NEWID();
  EXEC @lock=sys.sp_getapplock @Resource=N''CalledTogether:accounts:administration'',@LockMode=''Exclusive'',@LockOwner=''Transaction'',@LockTimeout=5000;
  IF @lock<0 THROW 53201,''Account administration is busy.'',1;
  SET @now=SYSUTCDATETIME();
  SELECT @actor=u.id FROM dbo.AuthSessions s JOIN dbo.AuthUsers u ON u.id=s.userId
    JOIN dbo.AuthRoleAssignments r ON r.UserId=u.id AND r.Role=''Administrator''
    WHERE s.id=@SessionId AND s.expiresAt>@now AND u.disabled=0 AND u.activatedAt IS NOT NULL AND u.emailVerified=1
      AND EXISTS(SELECT 1 FROM dbo.AuthInvitations i WHERE i.UserId=u.id AND i.AcceptedAt IS NOT NULL);
  IF @actor IS NULL THROW 53204,''Administrator required.'',1;
  IF @Action IS NULL OR @Action NOT IN (''create'',''grant_role'',''revoke_role'',''enable'',''disable'',''revoke_sessions'',''set_roles'') THROW 53203,''Invalid account operation.'',1;
  IF @Action=''create''
  BEGIN
   IF @Email IS NULL OR @Name IS NULL OR LEN(LTRIM(RTRIM(@Name)))=0 OR @Email<>LOWER(@Email) COLLATE Latin1_General_100_BIN2 OR ISJSON(@Roles)<>1 OR @Roles IS NULL OR LEFT(LTRIM(@Roles),1)<>''['' THROW 53203,''Invalid account.'',1;
   IF NOT EXISTS(SELECT 1 FROM OPENJSON(@Roles)) OR EXISTS(SELECT 1 FROM OPENJSON(@Roles) WHERE type<>1 OR value NOT IN (''Writer'',''Approver'',''Administrator'')) THROW 53203,''Assign at least one valid role.'',1;
   SET @TargetId=LOWER(CONVERT(nvarchar(36),NEWID()));
   INSERT dbo.EditorialActors(Id,Issuer,Subject,DisplayName) VALUES(CONVERT(uniqueidentifier,@TargetId),N''urn:called-together:users'',@TargetId,@Name);
   INSERT dbo.AuthUsers(id,name,email,emailVerified,createdAt,updatedAt,actorId) VALUES(@TargetId,@Name,@Email,0,@now,@now,CONVERT(uniqueidentifier,@TargetId));
   INSERT dbo.AuthRoleAssignments(UserId,Role) SELECT DISTINCT @TargetId,value FROM OPENJSON(@Roles);
   INSERT dbo.AuthInvitations(Id,UserId,InvitedBy,CreatedAt,ExpiresAt) VALUES(NEWID(),@TargetId,@actor,@now,DATEADD(day,7,@now));
   INSERT dbo.ActivityEvents(Id,EventType,Outcome,ActorKind,ActingAccountId,TargetAccountId,Role,Reason,CorrelationId)
     SELECT NEWID(),''role_granted'',''success'',''account'',@actor,@TargetId,value,''completed'',@correlation FROM (SELECT DISTINCT value FROM OPENJSON(@Roles)) roles;
   INSERT dbo.AuthNotifications(UserId) VALUES(@TargetId);
   SET @event=''account_created'';
  END
  ELSE
  BEGIN
   IF NOT EXISTS(SELECT 1 FROM dbo.AuthUsers WHERE id=@TargetId) THROW 53203,''Unknown account.'',1;
   IF @Action IN (''grant_role'',''revoke_role'') AND (@Role IS NULL OR @Role NOT IN (''Writer'',''Approver'',''Administrator'')) THROW 53203,''Invalid role.'',1;
   IF @Action=''grant_role''
   BEGIN
    IF EXISTS(SELECT 1 FROM dbo.AuthRoleAssignments WHERE UserId=@TargetId AND Role=@Role) THROW 53203,''Role already assigned.'',1;
    INSERT dbo.AuthRoleAssignments(UserId,Role) VALUES(@TargetId,@Role);
   END
   IF @Action=''revoke_role''
   BEGIN
    DELETE dbo.AuthRoleAssignments WHERE UserId=@TargetId AND Role=@Role;
    IF @@ROWCOUNT<>1 THROW 53203,''Role not assigned.'',1;
   END
   IF @Action=''set_roles''
   BEGIN
    IF @Roles IS NULL OR ISJSON(@Roles)<>1 OR LEFT(LTRIM(@Roles),1)<>''[''
      OR @ExpectedRoles IS NULL OR ISJSON(@ExpectedRoles)<>1 OR LEFT(LTRIM(@ExpectedRoles),1)<>''[''
      THROW 53203,''Invalid role selections.'',1;
    IF EXISTS(SELECT 1 FROM OPENJSON(@Roles) WHERE type<>1 OR value COLLATE Latin1_General_100_BIN2 NOT IN (''Writer'',''Approver'',''Administrator''))
      OR EXISTS(SELECT 1 FROM OPENJSON(@ExpectedRoles) WHERE type<>1 OR value COLLATE Latin1_General_100_BIN2 NOT IN (''Writer'',''Approver'',''Administrator''))
      THROW 53203,''Invalid role selections.'',1;
    IF EXISTS(SELECT Role FROM dbo.AuthRoleAssignments WHERE UserId=@TargetId EXCEPT SELECT value COLLATE Latin1_General_100_BIN2 FROM OPENJSON(@ExpectedRoles))
      OR EXISTS(SELECT value COLLATE Latin1_General_100_BIN2 FROM OPENJSON(@ExpectedRoles) EXCEPT SELECT Role FROM dbo.AuthRoleAssignments WHERE UserId=@TargetId)
      THROW 53210,''The assigned roles changed.'',1;

    DECLARE @roleChanges TABLE(Role varchar(20), EventType varchar(40));
    DELETE FROM dbo.AuthRoleAssignments
      OUTPUT deleted.Role,''role_revoked'' INTO @roleChanges
      WHERE UserId=@TargetId AND Role NOT IN (SELECT value COLLATE Latin1_General_100_BIN2 FROM OPENJSON(@Roles));
    INSERT dbo.AuthRoleAssignments(UserId,Role)
      OUTPUT inserted.Role,''role_granted'' INTO @roleChanges
      SELECT @TargetId,roles.value FROM (
        SELECT value COLLATE Latin1_General_100_BIN2 AS value FROM OPENJSON(@Roles)
        EXCEPT SELECT Role FROM dbo.AuthRoleAssignments WHERE UserId=@TargetId
      ) roles;
    IF NOT EXISTS(SELECT 1 FROM @roleChanges)
    BEGIN
     COMMIT;
     RETURN;
    END;
    INSERT dbo.ActivityEvents(Id,EventType,Outcome,ActorKind,ActingAccountId,TargetAccountId,Role,Reason,CorrelationId)
      SELECT NEWID(),EventType,''success'',''account'',@actor,@TargetId,Role,''completed'',@correlation FROM @roleChanges;
   END
   IF @Action IN (''disable'',''enable'') UPDATE dbo.AuthUsers SET disabled=CASE WHEN @Action=''disable'' THEN 1 ELSE 0 END WHERE id=@TargetId;
   IF NOT EXISTS(SELECT 1 FROM dbo.AuthUsers u JOIN dbo.AuthRoleAssignments r ON r.UserId=u.id AND r.Role=''Administrator''
       WHERE u.disabled=0 AND u.activatedAt IS NOT NULL AND u.emailVerified=1 AND EXISTS(SELECT 1 FROM dbo.AuthInvitations i WHERE i.UserId=u.id AND i.AcceptedAt IS NOT NULL))
     THROW 53205,''An active administrator must remain.'',1;
   DELETE dbo.AuthSessions WHERE userId=@TargetId;
   INSERT dbo.ActivityEvents(Id,EventType,Outcome,ActorKind,ActingAccountId,TargetAccountId,Reason,CorrelationId)
     VALUES(NEWID(),''sessions_revoked'',''success'',''account'',@actor,@TargetId,''completed'',@correlation);
   SET @event=CASE @Action WHEN ''grant_role'' THEN ''role_granted'' WHEN ''revoke_role'' THEN ''role_revoked'' WHEN ''disable'' THEN ''account_disabled'' WHEN ''enable'' THEN ''account_enabled'' ELSE ''sessions_revoked'' END;
   UPDATE dbo.AuthUsers SET updatedAt=@now WHERE id=@TargetId;
  END
  IF @Action NOT IN (''revoke_sessions'',''set_roles'')
  INSERT dbo.ActivityEvents(Id,EventType,Outcome,ActorKind,ActingAccountId,TargetAccountId,Role,Reason,CorrelationId)
    VALUES(NEWID(),@event,''success'',''account'',@actor,@TargetId,CASE WHEN @Action IN (''grant_role'',''revoke_role'') THEN @Role END,''completed'',@correlation);
  COMMIT;
 END TRY
 BEGIN CATCH
  IF @@TRANCOUNT>0 ROLLBACK;
  THROW;
 END CATCH
END';
