CREATE TABLE IF NOT EXISTS `__EFMigrationsHistory` (
    `MigrationId` varchar(150) CHARACTER SET utf8mb4 NOT NULL,
    `ProductVersion` varchar(32) CHARACTER SET utf8mb4 NOT NULL,
    CONSTRAINT `PK___EFMigrationsHistory` PRIMARY KEY (`MigrationId`)
) CHARACTER SET=utf8mb4;

START TRANSACTION;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260825205855_InitialCreate') THEN

    ALTER DATABASE CHARACTER SET utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260825205855_InitialCreate') THEN

    CREATE TABLE `Users` (
        `Id` char(36) COLLATE ascii_general_ci NOT NULL,
        `Username` varchar(255) CHARACTER SET utf8mb4 NOT NULL,
        `Role` longtext CHARACTER SET utf8mb4 NOT NULL,
        `Email` longtext CHARACTER SET utf8mb4 NULL,
        `CreatedDate` datetime(6) NOT NULL,
        `GoogleId` longtext CHARACTER SET utf8mb4 NULL,
        CONSTRAINT `PK_Users` PRIMARY KEY (`Id`)
    ) CHARACTER SET=utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260825205855_InitialCreate') THEN

    CREATE TABLE `Families` (
        `Id` char(36) COLLATE ascii_general_ci NOT NULL,
        `CreatedDate` datetime(6) NOT NULL,
        `Name` longtext CHARACTER SET utf8mb4 NOT NULL,
        `Description` longtext CHARACTER SET utf8mb4 NULL,
        `OwnerId` char(36) COLLATE ascii_general_ci NOT NULL,
        CONSTRAINT `PK_Families` PRIMARY KEY (`Id`),
        CONSTRAINT `FK_Families_Users_OwnerId` FOREIGN KEY (`OwnerId`) REFERENCES `Users` (`Id`) ON DELETE CASCADE
    ) CHARACTER SET=utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260825205855_InitialCreate') THEN

    CREATE TABLE `Mechanisms` (
        `Id` char(36) COLLATE ascii_general_ci NOT NULL,
        `CreatedDate` datetime(6) NOT NULL,
        `UpdatedDate` datetime(6) NOT NULL,
        `Name` longtext CHARACTER SET utf8mb4 NOT NULL,
        `Description` longtext CHARACTER SET utf8mb4 NULL,
        `FamilyId` char(36) COLLATE ascii_general_ci NOT NULL,
        CONSTRAINT `PK_Mechanisms` PRIMARY KEY (`Id`),
        CONSTRAINT `FK_Mechanisms_Families_FamilyId` FOREIGN KEY (`FamilyId`) REFERENCES `Families` (`Id`) ON DELETE CASCADE
    ) CHARACTER SET=utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260825205855_InitialCreate') THEN

    CREATE TABLE `Phases` (
        `Id` char(36) COLLATE ascii_general_ci NOT NULL,
        `CreatedDate` datetime(6) NOT NULL,
        `UpdatedDate` datetime(6) NOT NULL,
        `Name` longtext CHARACTER SET utf8mb4 NOT NULL,
        `Description` longtext CHARACTER SET utf8mb4 NULL,
        `FamilyId` char(36) COLLATE ascii_general_ci NOT NULL,
        CONSTRAINT `PK_Phases` PRIMARY KEY (`Id`),
        CONSTRAINT `FK_Phases_Families_FamilyId` FOREIGN KEY (`FamilyId`) REFERENCES `Families` (`Id`) ON DELETE CASCADE
    ) CHARACTER SET=utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260825205855_InitialCreate') THEN

    CREATE TABLE `Species` (
        `Id` char(36) COLLATE ascii_general_ci NOT NULL,
        `CreatedDate` datetime(6) NOT NULL,
        `UpdatedDate` datetime(6) NOT NULL,
        `Name` longtext CHARACTER SET utf8mb4 NOT NULL,
        `Description` longtext CHARACTER SET utf8mb4 NULL,
        `IsThirdBody` tinyint(1) NULL,
        `MolecularWeight` double NULL,
        `ConstantConcentration` double NULL,
        `ConstantMixingRatio` double NULL,
        `OtherProperties` json NULL,
        `AbsoluteTolerance` double NULL,
        `FamilyId` char(36) COLLATE ascii_general_ci NOT NULL,
        CONSTRAINT `PK_Species` PRIMARY KEY (`Id`),
        CONSTRAINT `FK_Species_Families_FamilyId` FOREIGN KEY (`FamilyId`) REFERENCES `Families` (`Id`) ON DELETE CASCADE
    ) CHARACTER SET=utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260825205855_InitialCreate') THEN

    CREATE TABLE `MechanismPhase` (
        `MechanismId` char(36) COLLATE ascii_general_ci NOT NULL,
        `PhaseId` char(36) COLLATE ascii_general_ci NOT NULL,
        CONSTRAINT `PK_MechanismPhase` PRIMARY KEY (`MechanismId`, `PhaseId`),
        CONSTRAINT `FK_MechanismPhase_Mechanisms_MechanismId` FOREIGN KEY (`MechanismId`) REFERENCES `Mechanisms` (`Id`) ON DELETE CASCADE,
        CONSTRAINT `FK_MechanismPhase_Phases_PhaseId` FOREIGN KEY (`PhaseId`) REFERENCES `Phases` (`Id`) ON DELETE CASCADE
    ) CHARACTER SET=utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260825205855_InitialCreate') THEN

    CREATE TABLE `MechanismSpecies` (
        `MechanismId` char(36) COLLATE ascii_general_ci NOT NULL,
        `SpeciesId` char(36) COLLATE ascii_general_ci NOT NULL,
        CONSTRAINT `PK_MechanismSpecies` PRIMARY KEY (`MechanismId`, `SpeciesId`),
        CONSTRAINT `FK_MechanismSpecies_Mechanisms_MechanismId` FOREIGN KEY (`MechanismId`) REFERENCES `Mechanisms` (`Id`) ON DELETE CASCADE,
        CONSTRAINT `FK_MechanismSpecies_Species_SpeciesId` FOREIGN KEY (`SpeciesId`) REFERENCES `Species` (`Id`) ON DELETE CASCADE
    ) CHARACTER SET=utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260825205855_InitialCreate') THEN

    CREATE TABLE `PhaseSpecies` (
        `PhasesId` char(36) COLLATE ascii_general_ci NOT NULL,
        `SpeciesId` char(36) COLLATE ascii_general_ci NOT NULL,
        CONSTRAINT `PK_PhaseSpecies` PRIMARY KEY (`PhasesId`, `SpeciesId`),
        CONSTRAINT `FK_PhaseSpecies_Phases_PhasesId` FOREIGN KEY (`PhasesId`) REFERENCES `Phases` (`Id`) ON DELETE CASCADE,
        CONSTRAINT `FK_PhaseSpecies_Species_SpeciesId` FOREIGN KEY (`SpeciesId`) REFERENCES `Species` (`Id`) ON DELETE CASCADE
    ) CHARACTER SET=utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260825205855_InitialCreate') THEN

    CREATE TABLE `Reactions` (
        `Id` char(36) COLLATE ascii_general_ci NOT NULL,
        `CreatedDate` datetime(6) NOT NULL,
        `UpdatedDate` datetime(6) NOT NULL,
        `Name` longtext CHARACTER SET utf8mb4 NOT NULL,
        `ReactionType` longtext CHARACTER SET utf8mb4 NOT NULL,
        `Description` longtext CHARACTER SET utf8mb4 NULL,
        `GasPhaseId` char(36) COLLATE ascii_general_ci NULL,
        `GasPhaseSpeciesId` char(36) COLLATE ascii_general_ci NULL,
        `AerosolPhaseId` char(36) COLLATE ascii_general_ci NULL,
        `AerosolPhaseSpeciesId` char(36) COLLATE ascii_general_ci NULL,
        `AerosolPhaseWaterId` char(36) COLLATE ascii_general_ci NULL,
        `FamilyId` char(36) COLLATE ascii_general_ci NOT NULL,
        CONSTRAINT `PK_Reactions` PRIMARY KEY (`Id`),
        CONSTRAINT `FK_Reactions_Families_FamilyId` FOREIGN KEY (`FamilyId`) REFERENCES `Families` (`Id`) ON DELETE CASCADE,
        CONSTRAINT `FK_Reactions_Phases_AerosolPhaseId` FOREIGN KEY (`AerosolPhaseId`) REFERENCES `Phases` (`Id`) ON DELETE SET NULL,
        CONSTRAINT `FK_Reactions_Phases_GasPhaseId` FOREIGN KEY (`GasPhaseId`) REFERENCES `Phases` (`Id`) ON DELETE SET NULL,
        CONSTRAINT `FK_Reactions_Species_AerosolPhaseSpeciesId` FOREIGN KEY (`AerosolPhaseSpeciesId`) REFERENCES `Species` (`Id`) ON DELETE SET NULL,
        CONSTRAINT `FK_Reactions_Species_AerosolPhaseWaterId` FOREIGN KEY (`AerosolPhaseWaterId`) REFERENCES `Species` (`Id`) ON DELETE SET NULL,
        CONSTRAINT `FK_Reactions_Species_GasPhaseSpeciesId` FOREIGN KEY (`GasPhaseSpeciesId`) REFERENCES `Species` (`Id`) ON DELETE SET NULL
    ) CHARACTER SET=utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260825205855_InitialCreate') THEN

    CREATE TABLE `MechanismReaction` (
        `MechanismId` char(36) COLLATE ascii_general_ci NOT NULL,
        `ReactionId` char(36) COLLATE ascii_general_ci NOT NULL,
        CONSTRAINT `PK_MechanismReaction` PRIMARY KEY (`MechanismId`, `ReactionId`),
        CONSTRAINT `FK_MechanismReaction_Mechanisms_MechanismId` FOREIGN KEY (`MechanismId`) REFERENCES `Mechanisms` (`Id`) ON DELETE CASCADE,
        CONSTRAINT `FK_MechanismReaction_Reactions_ReactionId` FOREIGN KEY (`ReactionId`) REFERENCES `Reactions` (`Id`) ON DELETE CASCADE
    ) CHARACTER SET=utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260825205855_InitialCreate') THEN

    CREATE TABLE `Products` (
        `ReactionId` char(36) COLLATE ascii_general_ci NOT NULL,
        `SpeciesId` char(36) COLLATE ascii_general_ci NOT NULL,
        `Coefficient` double NOT NULL,
        `Branch` longtext CHARACTER SET utf8mb4 NULL,
        CONSTRAINT `PK_Products` PRIMARY KEY (`ReactionId`, `SpeciesId`),
        CONSTRAINT `FK_Products_Reactions_ReactionId` FOREIGN KEY (`ReactionId`) REFERENCES `Reactions` (`Id`) ON DELETE CASCADE,
        CONSTRAINT `FK_Products_Species_SpeciesId` FOREIGN KEY (`SpeciesId`) REFERENCES `Species` (`Id`) ON DELETE CASCADE
    ) CHARACTER SET=utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260825205855_InitialCreate') THEN

    CREATE TABLE `Reactants` (
        `ReactionId` char(36) COLLATE ascii_general_ci NOT NULL,
        `SpeciesId` char(36) COLLATE ascii_general_ci NOT NULL,
        `Coefficient` double NOT NULL,
        CONSTRAINT `PK_Reactants` PRIMARY KEY (`ReactionId`, `SpeciesId`),
        CONSTRAINT `FK_Reactants_Reactions_ReactionId` FOREIGN KEY (`ReactionId`) REFERENCES `Reactions` (`Id`) ON DELETE CASCADE,
        CONSTRAINT `FK_Reactants_Species_SpeciesId` FOREIGN KEY (`SpeciesId`) REFERENCES `Species` (`Id`) ON DELETE CASCADE
    ) CHARACTER SET=utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260825205855_InitialCreate') THEN

    CREATE TABLE `ReactionNumericalAttributes` (
        `ReactionId` char(36) COLLATE ascii_general_ci NOT NULL,
        `SerializationKey` varchar(255) CHARACTER SET utf8mb4 NOT NULL,
        `Value` double NOT NULL,
        CONSTRAINT `PK_ReactionNumericalAttributes` PRIMARY KEY (`ReactionId`, `SerializationKey`),
        CONSTRAINT `FK_ReactionNumericalAttributes_Reactions_ReactionId` FOREIGN KEY (`ReactionId`) REFERENCES `Reactions` (`Id`) ON DELETE CASCADE
    ) CHARACTER SET=utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260825205855_InitialCreate') THEN

    CREATE TABLE `ReactionStringAttributes` (
        `ReactionId` char(36) COLLATE ascii_general_ci NOT NULL,
        `SerializationKey` varchar(255) CHARACTER SET utf8mb4 NOT NULL,
        `Value` longtext CHARACTER SET utf8mb4 NOT NULL,
        CONSTRAINT `PK_ReactionStringAttributes` PRIMARY KEY (`ReactionId`, `SerializationKey`),
        CONSTRAINT `FK_ReactionStringAttributes_Reactions_ReactionId` FOREIGN KEY (`ReactionId`) REFERENCES `Reactions` (`Id`) ON DELETE CASCADE
    ) CHARACTER SET=utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260825205855_InitialCreate') THEN

    CREATE INDEX `IX_Families_OwnerId` ON `Families` (`OwnerId`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260825205855_InitialCreate') THEN

    CREATE INDEX `IX_MechanismPhase_PhaseId` ON `MechanismPhase` (`PhaseId`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260825205855_InitialCreate') THEN

    CREATE INDEX `IX_MechanismReaction_ReactionId` ON `MechanismReaction` (`ReactionId`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260825205855_InitialCreate') THEN

    CREATE INDEX `IX_Mechanisms_FamilyId` ON `Mechanisms` (`FamilyId`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260825205855_InitialCreate') THEN

    CREATE INDEX `IX_MechanismSpecies_SpeciesId` ON `MechanismSpecies` (`SpeciesId`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260825205855_InitialCreate') THEN

    CREATE INDEX `IX_Phases_FamilyId` ON `Phases` (`FamilyId`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260825205855_InitialCreate') THEN

    CREATE INDEX `IX_PhaseSpecies_SpeciesId` ON `PhaseSpecies` (`SpeciesId`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260825205855_InitialCreate') THEN

    CREATE INDEX `IX_Products_SpeciesId` ON `Products` (`SpeciesId`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260825205855_InitialCreate') THEN

    CREATE INDEX `IX_Reactants_SpeciesId` ON `Reactants` (`SpeciesId`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260825205855_InitialCreate') THEN

    CREATE INDEX `IX_Reactions_AerosolPhaseId` ON `Reactions` (`AerosolPhaseId`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260825205855_InitialCreate') THEN

    CREATE INDEX `IX_Reactions_AerosolPhaseSpeciesId` ON `Reactions` (`AerosolPhaseSpeciesId`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260825205855_InitialCreate') THEN

    CREATE INDEX `IX_Reactions_AerosolPhaseWaterId` ON `Reactions` (`AerosolPhaseWaterId`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260825205855_InitialCreate') THEN

    CREATE INDEX `IX_Reactions_FamilyId` ON `Reactions` (`FamilyId`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260825205855_InitialCreate') THEN

    CREATE INDEX `IX_Reactions_GasPhaseId` ON `Reactions` (`GasPhaseId`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260825205855_InitialCreate') THEN

    CREATE INDEX `IX_Reactions_GasPhaseSpeciesId` ON `Reactions` (`GasPhaseSpeciesId`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260825205855_InitialCreate') THEN

    CREATE INDEX `IX_Species_FamilyId` ON `Species` (`FamilyId`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260825205855_InitialCreate') THEN

    CREATE UNIQUE INDEX `idx_users_username` ON `Users` (`Username`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260825205855_InitialCreate') THEN

    INSERT INTO `__EFMigrationsHistory` (`MigrationId`, `ProductVersion`)
    VALUES ('20260825205855_InitialCreate', '8.0.10');

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

COMMIT;

START TRANSACTION;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260911160825_AddArrheniusParameters') THEN

    CREATE TABLE `ArrheniusParameters` (
        `ReactionId` char(36) COLLATE ascii_general_ci NOT NULL,
        `A` double NULL,
        `B` double NULL,
        `C` double NULL,
        `Ea` double NULL,
        `D` double NULL,
        `E` double NULL,
        CONSTRAINT `PK_ArrheniusParameters` PRIMARY KEY (`ReactionId`),
        CONSTRAINT `FK_ArrheniusParameters_Reactions_ReactionId` FOREIGN KEY (`ReactionId`) REFERENCES `Reactions` (`Id`) ON DELETE CASCADE
    ) CHARACTER SET=utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260911160825_AddArrheniusParameters') THEN

    INSERT INTO `__EFMigrationsHistory` (`MigrationId`, `ProductVersion`)
    VALUES ('20260911160825_AddArrheniusParameters', '8.0.10');

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

COMMIT;

START TRANSACTION;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260916151848_AddTunnelingParameters') THEN

    CREATE TABLE `TunnelingParameters` (
        `ReactionId` char(36) COLLATE ascii_general_ci NOT NULL,
        `A` double NULL,
        `B` double NULL,
        `C` double NULL,
        CONSTRAINT `PK_TunnelingParameters` PRIMARY KEY (`ReactionId`),
        CONSTRAINT `FK_TunnelingParameters_Reactions_ReactionId` FOREIGN KEY (`ReactionId`) REFERENCES `Reactions` (`Id`) ON DELETE CASCADE
    ) CHARACTER SET=utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260916151848_AddTunnelingParameters') THEN

    INSERT INTO `__EFMigrationsHistory` (`MigrationId`, `ProductVersion`)
    VALUES ('20260916151848_AddTunnelingParameters', '8.0.10');

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

COMMIT;

START TRANSACTION;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260916163801_AddTroeParameters') THEN

    CREATE TABLE `TroeParameters` (
        `ReactionId` char(36) COLLATE ascii_general_ci NOT NULL,
        `K0A` double NULL,
        `K0B` double NULL,
        `K0C` double NULL,
        `KinfA` double NULL,
        `KinfB` double NULL,
        `KinfC` double NULL,
        `Fc` double NULL,
        `N` double NULL,
        CONSTRAINT `PK_TroeParameters` PRIMARY KEY (`ReactionId`),
        CONSTRAINT `FK_TroeParameters_Reactions_ReactionId` FOREIGN KEY (`ReactionId`) REFERENCES `Reactions` (`Id`) ON DELETE CASCADE
    ) CHARACTER SET=utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260916163801_AddTroeParameters') THEN

    INSERT INTO `__EFMigrationsHistory` (`MigrationId`, `ProductVersion`)
    VALUES ('20260916163801_AddTroeParameters', '8.0.10');

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

COMMIT;

START TRANSACTION;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260916165919_AddTernaryChemicalActivationParameters') THEN

    CREATE TABLE `TernaryChemicalActivationParameters` (
        `ReactionId` char(36) COLLATE ascii_general_ci NOT NULL,
        `K0A` double NULL,
        `K0B` double NULL,
        `K0C` double NULL,
        `KinfA` double NULL,
        `KinfB` double NULL,
        `KinfC` double NULL,
        `Fc` double NULL,
        `N` double NULL,
        CONSTRAINT `PK_TernaryChemicalActivationParameters` PRIMARY KEY (`ReactionId`),
        CONSTRAINT `FK_TernaryChemicalActivationParameters_Reactions_ReactionId` FOREIGN KEY (`ReactionId`) REFERENCES `Reactions` (`Id`) ON DELETE CASCADE
    ) CHARACTER SET=utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260916165919_AddTernaryChemicalActivationParameters') THEN

    INSERT INTO `__EFMigrationsHistory` (`MigrationId`, `ProductVersion`)
    VALUES ('20260916165919_AddTernaryChemicalActivationParameters', '8.0.10');

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

COMMIT;

START TRANSACTION;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260917151649_AddBranchedParameters') THEN

    CREATE TABLE `BranchedParameters` (
        `ReactionId` char(36) COLLATE ascii_general_ci NOT NULL,
        `X` double NULL,
        `Y` double NULL,
        `A0` double NULL,
        `N` double NULL,
        CONSTRAINT `PK_BranchedParameters` PRIMARY KEY (`ReactionId`),
        CONSTRAINT `FK_BranchedParameters_Reactions_ReactionId` FOREIGN KEY (`ReactionId`) REFERENCES `Reactions` (`Id`) ON DELETE CASCADE
    ) CHARACTER SET=utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260917151649_AddBranchedParameters') THEN

    INSERT INTO `__EFMigrationsHistory` (`MigrationId`, `ProductVersion`)
    VALUES ('20260917151649_AddBranchedParameters', '8.0.10');

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

COMMIT;

START TRANSACTION;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260918003206_AddTaylorSeriesParameters') THEN

    CREATE TABLE `TaylorSeriesParameters` (
        `ReactionId` char(36) COLLATE ascii_general_ci NOT NULL,
        `A` double NULL,
        `B` double NULL,
        `C` double NULL,
        `Ea` double NULL,
        `D` double NULL,
        `E` double NULL,
        `TaylorCoefficients` longtext CHARACTER SET utf8mb4 NULL,
        CONSTRAINT `PK_TaylorSeriesParameters` PRIMARY KEY (`ReactionId`),
        CONSTRAINT `FK_TaylorSeriesParameters_Reactions_ReactionId` FOREIGN KEY (`ReactionId`) REFERENCES `Reactions` (`Id`) ON DELETE CASCADE
    ) CHARACTER SET=utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260918003206_AddTaylorSeriesParameters') THEN

    INSERT INTO `__EFMigrationsHistory` (`MigrationId`, `ProductVersion`)
    VALUES ('20260918003206_AddTaylorSeriesParameters', '8.0.10');

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

COMMIT;

START TRANSACTION;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260918004909_AddSurfaceParameters') THEN

    CREATE TABLE `SurfaceParameters` (
        `ReactionId` char(36) COLLATE ascii_general_ci NOT NULL,
        `ReactionProbability` double NULL,
        CONSTRAINT `PK_SurfaceParameters` PRIMARY KEY (`ReactionId`),
        CONSTRAINT `FK_SurfaceParameters_Reactions_ReactionId` FOREIGN KEY (`ReactionId`) REFERENCES `Reactions` (`Id`) ON DELETE CASCADE
    ) CHARACTER SET=utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260918004909_AddSurfaceParameters') THEN

    INSERT INTO `__EFMigrationsHistory` (`MigrationId`, `ProductVersion`)
    VALUES ('20260918004909_AddSurfaceParameters', '8.0.10');

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

COMMIT;

START TRANSACTION;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260918160500_AddEmissionParameters') THEN

    CREATE TABLE `EmissionParameters` (
        `ReactionId` char(36) COLLATE ascii_general_ci NOT NULL,
        `ScalingFactor` double NULL,
        CONSTRAINT `PK_EmissionParameters` PRIMARY KEY (`ReactionId`),
        CONSTRAINT `FK_EmissionParameters_Reactions_ReactionId` FOREIGN KEY (`ReactionId`) REFERENCES `Reactions` (`Id`) ON DELETE CASCADE
    ) CHARACTER SET=utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260918160500_AddEmissionParameters') THEN

    INSERT INTO `__EFMigrationsHistory` (`MigrationId`, `ProductVersion`)
    VALUES ('20260918160500_AddEmissionParameters', '8.0.10');

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

COMMIT;

START TRANSACTION;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260918163457_AddFirstOrderLossParameters') THEN

    CREATE TABLE `FirstOrderLossParameters` (
        `ReactionId` char(36) COLLATE ascii_general_ci NOT NULL,
        `ScalingFactor` double NULL,
        CONSTRAINT `PK_FirstOrderLossParameters` PRIMARY KEY (`ReactionId`),
        CONSTRAINT `FK_FirstOrderLossParameters_Reactions_ReactionId` FOREIGN KEY (`ReactionId`) REFERENCES `Reactions` (`Id`) ON DELETE CASCADE
    ) CHARACTER SET=utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260918163457_AddFirstOrderLossParameters') THEN

    INSERT INTO `__EFMigrationsHistory` (`MigrationId`, `ProductVersion`)
    VALUES ('20260918163457_AddFirstOrderLossParameters', '8.0.10');

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

COMMIT;

START TRANSACTION;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260918165228_AddPhotolysisParameters') THEN

    CREATE TABLE `PhotolysisParameters` (
        `ReactionId` char(36) COLLATE ascii_general_ci NOT NULL,
        `ScalingFactor` double NULL,
        CONSTRAINT `PK_PhotolysisParameters` PRIMARY KEY (`ReactionId`),
        CONSTRAINT `FK_PhotolysisParameters_Reactions_ReactionId` FOREIGN KEY (`ReactionId`) REFERENCES `Reactions` (`Id`) ON DELETE CASCADE
    ) CHARACTER SET=utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260918165228_AddPhotolysisParameters') THEN

    INSERT INTO `__EFMigrationsHistory` (`MigrationId`, `ProductVersion`)
    VALUES ('20260918165228_AddPhotolysisParameters', '8.0.10');

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

COMMIT;

START TRANSACTION;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260918171332_AddUserDefinedParameters') THEN

    CREATE TABLE `UserDefinedParameters` (
        `ReactionId` char(36) COLLATE ascii_general_ci NOT NULL,
        `ScalingFactor` double NULL,
        CONSTRAINT `PK_UserDefinedParameters` PRIMARY KEY (`ReactionId`),
        CONSTRAINT `FK_UserDefinedParameters_Reactions_ReactionId` FOREIGN KEY (`ReactionId`) REFERENCES `Reactions` (`Id`) ON DELETE CASCADE
    ) CHARACTER SET=utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260918171332_AddUserDefinedParameters') THEN

    INSERT INTO `__EFMigrationsHistory` (`MigrationId`, `ProductVersion`)
    VALUES ('20260918171332_AddUserDefinedParameters', '8.0.10');

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

COMMIT;

START TRANSACTION;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260918174248_RemoveReactionAttributeTables') THEN

    DROP TABLE `ReactionNumericalAttributes`;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260918174248_RemoveReactionAttributeTables') THEN

    DROP TABLE `ReactionStringAttributes`;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260918174248_RemoveReactionAttributeTables') THEN

    INSERT INTO `__EFMigrationsHistory` (`MigrationId`, `ProductVersion`)
    VALUES ('20260918174248_RemoveReactionAttributeTables', '8.0.10');

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

COMMIT;

START TRANSACTION;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260921200544_AddOrcidIdToUsers') THEN

    ALTER TABLE `Users` ADD `OrcidId` longtext CHARACTER SET utf8mb4 NULL;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20260921200544_AddOrcidIdToUsers') THEN

    INSERT INTO `__EFMigrationsHistory` (`MigrationId`, `ProductVersion`)
    VALUES ('20260921200544_AddOrcidIdToUsers', '8.0.10');

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

COMMIT;

START TRANSACTION;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261001174232_AddUserFirstLast') THEN

    ALTER TABLE `Users` ADD `FirstName` longtext CHARACTER SET utf8mb4 NULL;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261001174232_AddUserFirstLast') THEN

    ALTER TABLE `Users` ADD `LastName` longtext CHARACTER SET utf8mb4 NULL;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261001174232_AddUserFirstLast') THEN

    INSERT INTO `__EFMigrationsHistory` (`MigrationId`, `ProductVersion`)
    VALUES ('20261001174232_AddUserFirstLast', '8.0.10');

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

COMMIT;

START TRANSACTION;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261005181222_RemoveIndexFromUsers') THEN

    ALTER TABLE `Users` DROP INDEX `idx_users_username`;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261005181222_RemoveIndexFromUsers') THEN

    ALTER TABLE `Users` MODIFY COLUMN `Username` longtext CHARACTER SET utf8mb4 NOT NULL;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261005181222_RemoveIndexFromUsers') THEN

    INSERT INTO `__EFMigrationsHistory` (`MigrationId`, `ProductVersion`)
    VALUES ('20261005181222_RemoveIndexFromUsers', '8.0.10');

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

COMMIT;

START TRANSACTION;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261007174543_ChangeUserRoleToEnum') THEN

    ALTER TABLE `Users` MODIFY COLUMN `Role` int NOT NULL;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261007174543_ChangeUserRoleToEnum') THEN

    INSERT INTO `__EFMigrationsHistory` (`MigrationId`, `ProductVersion`)
    VALUES ('20261007174543_ChangeUserRoleToEnum', '8.0.10');

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

COMMIT;

START TRANSACTION;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261016165142_AddUserPreferences') THEN

    CREATE TABLE `UserPreferences` (
        `UserId` char(36) COLLATE ascii_general_ci NOT NULL,
        `ArrheniusRateUnits` int NOT NULL,
        `BranchedRateUnits` int NOT NULL,
        `TaylorSeriesRateUnits` int NOT NULL,
        `TernaryChemicalActivationRateUnits` int NOT NULL,
        `TroeRateUnits` int NOT NULL,
        `TunnelingRateUnits` int NOT NULL,
        CONSTRAINT `PK_UserPreferences` PRIMARY KEY (`UserId`),
        CONSTRAINT `FK_UserPreferences_Users_UserId` FOREIGN KEY (`UserId`) REFERENCES `Users` (`Id`) ON DELETE CASCADE
    ) CHARACTER SET=utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261016165142_AddUserPreferences') THEN

    INSERT INTO `__EFMigrationsHistory` (`MigrationId`, `ProductVersion`)
    VALUES ('20261016165142_AddUserPreferences', '8.0.10');

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

COMMIT;

START TRANSACTION;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261019222014_AddPhaseSpeciesDiffusionCoefficient') THEN

    ALTER TABLE `PhaseSpecies` ADD `DiffusionCoefficient` double NULL;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261019222014_AddPhaseSpeciesDiffusionCoefficient') THEN

    INSERT INTO `__EFMigrationsHistory` (`MigrationId`, `ProductVersion`)
    VALUES ('20261019222014_AddPhaseSpeciesDiffusionCoefficient', '8.0.10');

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

COMMIT;

START TRANSACTION;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261020195108_AddFamilyVersion') THEN

    ALTER TABLE `Phases` DROP FOREIGN KEY `FK_Phases_Families_FamilyId`;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261020195108_AddFamilyVersion') THEN

    ALTER TABLE `Reactions` DROP FOREIGN KEY `FK_Reactions_Families_FamilyId`;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261020195108_AddFamilyVersion') THEN

    ALTER TABLE `Species` DROP FOREIGN KEY `FK_Species_Families_FamilyId`;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261020195108_AddFamilyVersion') THEN

    ALTER TABLE `Species` RENAME COLUMN `FamilyId` TO `FamilyVersionId`;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261020195108_AddFamilyVersion') THEN

    ALTER TABLE `Species` RENAME INDEX `IX_Species_FamilyId` TO `IX_Species_FamilyVersionId`;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261020195108_AddFamilyVersion') THEN

    ALTER TABLE `Reactions` RENAME COLUMN `FamilyId` TO `FamilyVersionId`;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261020195108_AddFamilyVersion') THEN

    ALTER TABLE `Reactions` RENAME INDEX `IX_Reactions_FamilyId` TO `IX_Reactions_FamilyVersionId`;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261020195108_AddFamilyVersion') THEN

    ALTER TABLE `Phases` RENAME COLUMN `FamilyId` TO `FamilyVersionId`;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261020195108_AddFamilyVersion') THEN

    ALTER TABLE `Phases` RENAME INDEX `IX_Phases_FamilyId` TO `IX_Phases_FamilyVersionId`;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261020195108_AddFamilyVersion') THEN

    ALTER TABLE `Mechanisms` ADD `FamilyVersionId` char(36) COLLATE ascii_general_ci NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000';

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261020195108_AddFamilyVersion') THEN

    ALTER TABLE `Families` ADD `CurrentVersionId` char(36) COLLATE ascii_general_ci NULL;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261020195108_AddFamilyVersion') THEN

    CREATE TABLE `FamilyVersions` (
        `Id` char(36) COLLATE ascii_general_ci NOT NULL,
        `CreatedDate` datetime(6) NOT NULL,
        `FamilyId` char(36) COLLATE ascii_general_ci NOT NULL,
        CONSTRAINT `PK_FamilyVersions` PRIMARY KEY (`Id`),
        CONSTRAINT `FK_FamilyVersions_Families_FamilyId` FOREIGN KEY (`FamilyId`) REFERENCES `Families` (`Id`) ON DELETE CASCADE
    ) CHARACTER SET=utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261020195108_AddFamilyVersion') THEN

    CREATE INDEX `IX_Mechanisms_FamilyVersionId` ON `Mechanisms` (`FamilyVersionId`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261020195108_AddFamilyVersion') THEN

    CREATE INDEX `IX_Families_CurrentVersionId` ON `Families` (`CurrentVersionId`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261020195108_AddFamilyVersion') THEN

    CREATE INDEX `IX_FamilyVersions_FamilyId` ON `FamilyVersions` (`FamilyId`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261020195108_AddFamilyVersion') THEN

    ALTER TABLE `Families` ADD CONSTRAINT `FK_Families_FamilyVersions_CurrentVersionId` FOREIGN KEY (`CurrentVersionId`) REFERENCES `FamilyVersions` (`Id`) ON DELETE SET NULL;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261020195108_AddFamilyVersion') THEN

    ALTER TABLE `Mechanisms` ADD CONSTRAINT `FK_Mechanisms_FamilyVersions_FamilyVersionId` FOREIGN KEY (`FamilyVersionId`) REFERENCES `FamilyVersions` (`Id`) ON DELETE CASCADE;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261020195108_AddFamilyVersion') THEN

    ALTER TABLE `Phases` ADD CONSTRAINT `FK_Phases_FamilyVersions_FamilyVersionId` FOREIGN KEY (`FamilyVersionId`) REFERENCES `FamilyVersions` (`Id`) ON DELETE CASCADE;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261020195108_AddFamilyVersion') THEN

    ALTER TABLE `Reactions` ADD CONSTRAINT `FK_Reactions_FamilyVersions_FamilyVersionId` FOREIGN KEY (`FamilyVersionId`) REFERENCES `FamilyVersions` (`Id`) ON DELETE CASCADE;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261020195108_AddFamilyVersion') THEN

    ALTER TABLE `Species` ADD CONSTRAINT `FK_Species_FamilyVersions_FamilyVersionId` FOREIGN KEY (`FamilyVersionId`) REFERENCES `FamilyVersions` (`Id`) ON DELETE CASCADE;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261020195108_AddFamilyVersion') THEN

    INSERT INTO `__EFMigrationsHistory` (`MigrationId`, `ProductVersion`)
    VALUES ('20261020195108_AddFamilyVersion', '8.0.10');

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

COMMIT;

START TRANSACTION;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261023143000_AddActivationParameterPreference') THEN

    ALTER TABLE `UserPreferences` ADD `ActivationParameter` int NOT NULL DEFAULT 0;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261023143000_AddActivationParameterPreference') THEN

    INSERT INTO `__EFMigrationsHistory` (`MigrationId`, `ProductVersion`)
    VALUES ('20261023143000_AddActivationParameterPreference', '8.0.10');

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

COMMIT;

START TRANSACTION;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261026221718_AddFamilyIsPublic') THEN

    ALTER TABLE `Families` ADD `IsPublic` tinyint(1) NOT NULL DEFAULT FALSE;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261026221718_AddFamilyIsPublic') THEN

    INSERT INTO `__EFMigrationsHistory` (`MigrationId`, `ProductVersion`)
    VALUES ('20261026221718_AddFamilyIsPublic', '8.0.10');

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

COMMIT;

START TRANSACTION;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261028211019_RemoveAerosolPhaseFields') THEN

    ALTER TABLE `Reactions` DROP FOREIGN KEY `FK_Reactions_Phases_AerosolPhaseId`;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261028211019_RemoveAerosolPhaseFields') THEN

    ALTER TABLE `Reactions` DROP FOREIGN KEY `FK_Reactions_Species_AerosolPhaseSpeciesId`;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261028211019_RemoveAerosolPhaseFields') THEN

    ALTER TABLE `Reactions` DROP FOREIGN KEY `FK_Reactions_Species_AerosolPhaseWaterId`;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261028211019_RemoveAerosolPhaseFields') THEN

    ALTER TABLE `Reactions` DROP INDEX `IX_Reactions_AerosolPhaseId`;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261028211019_RemoveAerosolPhaseFields') THEN

    ALTER TABLE `Reactions` DROP INDEX `IX_Reactions_AerosolPhaseSpeciesId`;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261028211019_RemoveAerosolPhaseFields') THEN

    ALTER TABLE `Reactions` DROP INDEX `IX_Reactions_AerosolPhaseWaterId`;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261028211019_RemoveAerosolPhaseFields') THEN

    ALTER TABLE `Reactions` DROP COLUMN `AerosolPhaseId`;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261028211019_RemoveAerosolPhaseFields') THEN

    ALTER TABLE `Reactions` DROP COLUMN `AerosolPhaseSpeciesId`;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261028211019_RemoveAerosolPhaseFields') THEN

    ALTER TABLE `Reactions` DROP COLUMN `AerosolPhaseWaterId`;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261028211019_RemoveAerosolPhaseFields') THEN

    INSERT INTO `__EFMigrationsHistory` (`MigrationId`, `ProductVersion`)
    VALUES ('20261028211019_RemoveAerosolPhaseFields', '8.0.10');

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

COMMIT;

START TRANSACTION;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261030144931_AddFamilyContributors') THEN

    CREATE TABLE `FamilyContributors` (
        `FamilyId` char(36) COLLATE ascii_general_ci NOT NULL,
        `UserId` char(36) COLLATE ascii_general_ci NOT NULL,
        `Role` int NOT NULL,
        CONSTRAINT `PK_FamilyContributors` PRIMARY KEY (`FamilyId`, `UserId`),
        CONSTRAINT `FK_FamilyContributors_Families_FamilyId` FOREIGN KEY (`FamilyId`) REFERENCES `Families` (`Id`) ON DELETE CASCADE,
        CONSTRAINT `FK_FamilyContributors_Users_UserId` FOREIGN KEY (`UserId`) REFERENCES `Users` (`Id`) ON DELETE CASCADE
    ) CHARACTER SET=utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261030144931_AddFamilyContributors') THEN

    CREATE INDEX `IX_FamilyContributors_UserId` ON `FamilyContributors` (`UserId`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261030144931_AddFamilyContributors') THEN

    INSERT INTO `__EFMigrationsHistory` (`MigrationId`, `ProductVersion`)
    VALUES ('20261030144931_AddFamilyContributors', '8.0.10');

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

COMMIT;

START TRANSACTION;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261104184000_AddIndexToUsers') THEN

    ALTER TABLE `Users` MODIFY COLUMN `Username` varchar(255) CHARACTER SET utf8mb4 NOT NULL;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261104184000_AddIndexToUsers') THEN

    CREATE UNIQUE INDEX `idx_users_username` ON `Users` (`Username`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261104184000_AddIndexToUsers') THEN

    INSERT INTO `__EFMigrationsHistory` (`MigrationId`, `ProductVersion`)
    VALUES ('20261104184000_AddIndexToUsers', '8.0.10');

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

COMMIT;

START TRANSACTION;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261105184647_AddOtherPropertiesToAllObjects') THEN

    ALTER TABLE `Reactions` ADD `OtherProperties` json NULL;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261105184647_AddOtherPropertiesToAllObjects') THEN

    ALTER TABLE `Phases` ADD `OtherProperties` json NULL;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261105184647_AddOtherPropertiesToAllObjects') THEN

    ALTER TABLE `Mechanisms` ADD `OtherProperties` json NULL;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261105184647_AddOtherPropertiesToAllObjects') THEN

    INSERT INTO `__EFMigrationsHistory` (`MigrationId`, `ProductVersion`)
    VALUES ('20261105184647_AddOtherPropertiesToAllObjects', '8.0.10');

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

COMMIT;

START TRANSACTION;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261109000025_AddVerifiedMechanismVersions') THEN

    ALTER TABLE `Species` ADD `SourceObjectId` char(36) COLLATE ascii_general_ci NULL;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261109000025_AddVerifiedMechanismVersions') THEN

    ALTER TABLE `Reactions` ADD `SourceObjectId` char(36) COLLATE ascii_general_ci NULL;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261109000025_AddVerifiedMechanismVersions') THEN

    ALTER TABLE `Phases` ADD `SourceObjectId` char(36) COLLATE ascii_general_ci NULL;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261109000025_AddVerifiedMechanismVersions') THEN

    ALTER TABLE `Mechanisms` ADD `SourceObjectId` char(36) COLLATE ascii_general_ci NULL;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261109000025_AddVerifiedMechanismVersions') THEN

    CREATE TABLE `VerifiedMechanismVersions` (
        `Id` char(36) COLLATE ascii_general_ci NOT NULL,
        `FamilyId` char(36) COLLATE ascii_general_ci NOT NULL,
        `FamilyVersionId` char(36) COLLATE ascii_general_ci NOT NULL,
        `SourceMechanismId` char(36) COLLATE ascii_general_ci NULL,
        `MechanismId` char(36) COLLATE ascii_general_ci NOT NULL,
        `Name` varchar(255) CHARACTER SET utf8mb4 NOT NULL,
        `Notes` longtext CHARACTER SET utf8mb4 NULL,
        `VerifiedDate` datetime(6) NOT NULL,
        `VerifierId` char(36) COLLATE ascii_general_ci NOT NULL,
        `IsDeprecated` tinyint(1) NOT NULL,
        `DeprecationReason` longtext CHARACTER SET utf8mb4 NULL,
        `DeprecatedDate` datetime(6) NULL,
        `DeprecatedById` char(36) COLLATE ascii_general_ci NULL,
        `BetterVersionId` char(36) COLLATE ascii_general_ci NULL,
        `DeprecationHistoryJson` json NULL,
        `IsArchived` tinyint(1) NOT NULL,
        `ArchivedDate` datetime(6) NULL,
        `ArchivedById` char(36) COLLATE ascii_general_ci NULL,
        `OriginalFamilyId` char(36) COLLATE ascii_general_ci NULL,
        `OriginalFamilyName` varchar(255) CHARACTER SET utf8mb4 NULL,
        `OriginalOwnerId` char(36) COLLATE ascii_general_ci NULL,
        `OriginalOwnerUsername` varchar(255) CHARACTER SET utf8mb4 NULL,
        CONSTRAINT `PK_VerifiedMechanismVersions` PRIMARY KEY (`Id`),
        CONSTRAINT `FK_VerifiedMechanismVersions_Families_FamilyId` FOREIGN KEY (`FamilyId`) REFERENCES `Families` (`Id`) ON DELETE CASCADE,
        CONSTRAINT `FK_VerifiedMechanismVersions_FamilyVersions_FamilyVersionId` FOREIGN KEY (`FamilyVersionId`) REFERENCES `FamilyVersions` (`Id`) ON DELETE CASCADE,
        CONSTRAINT `FK_VerifiedMechanismVersions_Mechanisms_MechanismId` FOREIGN KEY (`MechanismId`) REFERENCES `Mechanisms` (`Id`) ON DELETE CASCADE,
        CONSTRAINT `FK_VerifiedMechanismVersions_Users_ArchivedById` FOREIGN KEY (`ArchivedById`) REFERENCES `Users` (`Id`) ON DELETE SET NULL,
        CONSTRAINT `FK_VerifiedMechanismVersions_Users_DeprecatedById` FOREIGN KEY (`DeprecatedById`) REFERENCES `Users` (`Id`) ON DELETE SET NULL,
        CONSTRAINT `FK_VerifiedMechanismVersions_Users_VerifierId` FOREIGN KEY (`VerifierId`) REFERENCES `Users` (`Id`) ON DELETE RESTRICT
    ) CHARACTER SET=utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261109000025_AddVerifiedMechanismVersions') THEN

    CREATE INDEX `IX_VerifiedMechanismVersions_ArchivedById` ON `VerifiedMechanismVersions` (`ArchivedById`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261109000025_AddVerifiedMechanismVersions') THEN

    CREATE INDEX `IX_VerifiedMechanismVersions_DeprecatedById` ON `VerifiedMechanismVersions` (`DeprecatedById`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261109000025_AddVerifiedMechanismVersions') THEN

    CREATE INDEX `IX_VerifiedMechanismVersions_FamilyId` ON `VerifiedMechanismVersions` (`FamilyId`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261109000025_AddVerifiedMechanismVersions') THEN

    CREATE INDEX `IX_VerifiedMechanismVersions_FamilyVersionId` ON `VerifiedMechanismVersions` (`FamilyVersionId`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261109000025_AddVerifiedMechanismVersions') THEN

    CREATE INDEX `IX_VerifiedMechanismVersions_MechanismId` ON `VerifiedMechanismVersions` (`MechanismId`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261109000025_AddVerifiedMechanismVersions') THEN

    CREATE INDEX `IX_VerifiedMechanismVersions_VerifierId` ON `VerifiedMechanismVersions` (`VerifierId`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261109000025_AddVerifiedMechanismVersions') THEN

    INSERT INTO `__EFMigrationsHistory` (`MigrationId`, `ProductVersion`)
    VALUES ('20261109000025_AddVerifiedMechanismVersions', '8.0.10');

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

COMMIT;

START TRANSACTION;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261113180016_AddFamilyIsArchived') THEN

    ALTER TABLE `Families` ADD `IsArchived` tinyint(1) NOT NULL DEFAULT FALSE;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261113180016_AddFamilyIsArchived') THEN

    INSERT INTO `__EFMigrationsHistory` (`MigrationId`, `ProductVersion`)
    VALUES ('20261113180016_AddFamilyIsArchived', '8.0.10');

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

COMMIT;

START TRANSACTION;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261113195023_AddPhaseSpeciesDensity') THEN

    ALTER TABLE `PhaseSpecies` ADD `Density` double NULL;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261113195023_AddPhaseSpeciesDensity') THEN

    INSERT INTO `__EFMigrationsHistory` (`MigrationId`, `ProductVersion`)
    VALUES ('20261113195023_AddPhaseSpeciesDensity', '8.0.10');

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

COMMIT;

START TRANSACTION;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261116220223_AddChangeTracking') THEN

    CREATE TABLE `ChangeSets` (
        `Id` char(36) COLLATE ascii_general_ci NOT NULL,
        `FamilyId` char(36) COLLATE ascii_general_ci NOT NULL,
        `UserId` char(36) COLLATE ascii_general_ci NULL,
        `Timestamp` datetime(6) NOT NULL,
        `Note` longtext CHARACTER SET utf8mb4 NULL,
        CONSTRAINT `PK_ChangeSets` PRIMARY KEY (`Id`),
        CONSTRAINT `FK_ChangeSets_Families_FamilyId` FOREIGN KEY (`FamilyId`) REFERENCES `Families` (`Id`) ON DELETE CASCADE,
        CONSTRAINT `FK_ChangeSets_Users_UserId` FOREIGN KEY (`UserId`) REFERENCES `Users` (`Id`) ON DELETE SET NULL
    ) CHARACTER SET=utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261116220223_AddChangeTracking') THEN

    CREATE TABLE `ChangeEntries` (
        `Id` char(36) COLLATE ascii_general_ci NOT NULL,
        `ChangeSetId` char(36) COLLATE ascii_general_ci NOT NULL,
        `TargetType` varchar(255) CHARACTER SET utf8mb4 NOT NULL,
        `TargetId` char(36) COLLATE ascii_general_ci NOT NULL,
        `TargetName` longtext CHARACTER SET utf8mb4 NOT NULL,
        `Action` longtext CHARACTER SET utf8mb4 NOT NULL,
        `Before` longtext CHARACTER SET utf8mb4 NULL,
        `After` longtext CHARACTER SET utf8mb4 NULL,
        CONSTRAINT `PK_ChangeEntries` PRIMARY KEY (`Id`),
        CONSTRAINT `FK_ChangeEntries_ChangeSets_ChangeSetId` FOREIGN KEY (`ChangeSetId`) REFERENCES `ChangeSets` (`Id`) ON DELETE CASCADE
    ) CHARACTER SET=utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261116220223_AddChangeTracking') THEN

    CREATE INDEX `IX_ChangeEntries_ChangeSetId` ON `ChangeEntries` (`ChangeSetId`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261116220223_AddChangeTracking') THEN

    CREATE INDEX `IX_ChangeEntries_TargetType_TargetId` ON `ChangeEntries` (`TargetType`, `TargetId`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261116220223_AddChangeTracking') THEN

    CREATE INDEX `IX_ChangeSets_FamilyId_Timestamp` ON `ChangeSets` (`FamilyId`, `Timestamp`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261116220223_AddChangeTracking') THEN

    CREATE INDEX `IX_ChangeSets_UserId` ON `ChangeSets` (`UserId`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261116220223_AddChangeTracking') THEN

    INSERT INTO `__EFMigrationsHistory` (`MigrationId`, `ProductVersion`)
    VALUES ('20261116220223_AddChangeTracking', '8.0.10');

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

COMMIT;

START TRANSACTION;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261209205526_AddSpeciesAndReactionGroups') THEN

    ALTER TABLE `Reactions` ADD `ReactionGroupId` char(36) COLLATE ascii_general_ci NULL;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261209205526_AddSpeciesAndReactionGroups') THEN

    CREATE TABLE `ReactionGroups` (
        `Id` char(36) COLLATE ascii_general_ci NOT NULL,
        `SourceObjectId` char(36) COLLATE ascii_general_ci NULL,
        `CreatedDate` datetime(6) NOT NULL,
        `UpdatedDate` datetime(6) NOT NULL,
        `Name` longtext CHARACTER SET utf8mb4 NOT NULL,
        `Description` longtext CHARACTER SET utf8mb4 NULL,
        `SortOrder` int NULL,
        `FamilyVersionId` char(36) COLLATE ascii_general_ci NOT NULL,
        CONSTRAINT `PK_ReactionGroups` PRIMARY KEY (`Id`),
        CONSTRAINT `FK_ReactionGroups_FamilyVersions_FamilyVersionId` FOREIGN KEY (`FamilyVersionId`) REFERENCES `FamilyVersions` (`Id`) ON DELETE CASCADE
    ) CHARACTER SET=utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261209205526_AddSpeciesAndReactionGroups') THEN

    CREATE TABLE `SpeciesGroups` (
        `Id` char(36) COLLATE ascii_general_ci NOT NULL,
        `SourceObjectId` char(36) COLLATE ascii_general_ci NULL,
        `CreatedDate` datetime(6) NOT NULL,
        `UpdatedDate` datetime(6) NOT NULL,
        `Name` longtext CHARACTER SET utf8mb4 NOT NULL,
        `Description` longtext CHARACTER SET utf8mb4 NULL,
        `SortOrder` int NULL,
        `FamilyVersionId` char(36) COLLATE ascii_general_ci NOT NULL,
        CONSTRAINT `PK_SpeciesGroups` PRIMARY KEY (`Id`),
        CONSTRAINT `FK_SpeciesGroups_FamilyVersions_FamilyVersionId` FOREIGN KEY (`FamilyVersionId`) REFERENCES `FamilyVersions` (`Id`) ON DELETE CASCADE
    ) CHARACTER SET=utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261209205526_AddSpeciesAndReactionGroups') THEN

    CREATE TABLE `SpeciesGroupMembers` (
        `SpeciesGroupId` char(36) COLLATE ascii_general_ci NOT NULL,
        `SpeciesId` char(36) COLLATE ascii_general_ci NOT NULL,
        CONSTRAINT `PK_SpeciesGroupMembers` PRIMARY KEY (`SpeciesGroupId`, `SpeciesId`),
        CONSTRAINT `FK_SpeciesGroupMembers_SpeciesGroups_SpeciesGroupId` FOREIGN KEY (`SpeciesGroupId`) REFERENCES `SpeciesGroups` (`Id`) ON DELETE CASCADE,
        CONSTRAINT `FK_SpeciesGroupMembers_Species_SpeciesId` FOREIGN KEY (`SpeciesId`) REFERENCES `Species` (`Id`) ON DELETE CASCADE
    ) CHARACTER SET=utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261209205526_AddSpeciesAndReactionGroups') THEN

    CREATE INDEX `IX_Reactions_ReactionGroupId` ON `Reactions` (`ReactionGroupId`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261209205526_AddSpeciesAndReactionGroups') THEN

    CREATE INDEX `IX_ReactionGroups_FamilyVersionId` ON `ReactionGroups` (`FamilyVersionId`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261209205526_AddSpeciesAndReactionGroups') THEN

    CREATE INDEX `IX_SpeciesGroupMembers_SpeciesId` ON `SpeciesGroupMembers` (`SpeciesId`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261209205526_AddSpeciesAndReactionGroups') THEN

    CREATE INDEX `IX_SpeciesGroups_FamilyVersionId` ON `SpeciesGroups` (`FamilyVersionId`);

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261209205526_AddSpeciesAndReactionGroups') THEN

    ALTER TABLE `Reactions` ADD CONSTRAINT `FK_Reactions_ReactionGroups_ReactionGroupId` FOREIGN KEY (`ReactionGroupId`) REFERENCES `ReactionGroups` (`Id`) ON DELETE SET NULL;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261209205526_AddSpeciesAndReactionGroups') THEN

    INSERT INTO `__EFMigrationsHistory` (`MigrationId`, `ProductVersion`)
    VALUES ('20261209205526_AddSpeciesAndReactionGroups', '8.0.10');

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

COMMIT;

START TRANSACTION;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261216211522_AddTernaryChemicalActivationJpl19') THEN

    ALTER TABLE `UserPreferences` ADD `TernaryChemicalActivationJpl19RateUnits` int NOT NULL DEFAULT 0;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261216211522_AddTernaryChemicalActivationJpl19') THEN

    CREATE TABLE `TernaryChemicalActivationJpl19Parameters` (
        `ReactionId` char(36) COLLATE ascii_general_ci NOT NULL,
        `K0A` double NULL,
        `K0B` double NULL,
        `K0C` double NULL,
        `K0D` double NULL,
        `KinfA` double NULL,
        `KinfB` double NULL,
        `KinfC` double NULL,
        `KinfD` double NULL,
        `KintA` double NULL,
        `KintB` double NULL,
        `KintC` double NULL,
        `KintD` double NULL,
        `Fc` double NULL,
        `N` double NULL,
        CONSTRAINT `PK_TernaryChemicalActivationJpl19Parameters` PRIMARY KEY (`ReactionId`),
        CONSTRAINT `FK_TernaryChemicalActivationJpl19Parameters_Reactions_ReactionId` FOREIGN KEY (`ReactionId`) REFERENCES `Reactions` (`Id`) ON DELETE CASCADE
    ) CHARACTER SET=utf8mb4;

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

DROP PROCEDURE IF EXISTS MigrationsScript;
DELIMITER //
CREATE PROCEDURE MigrationsScript()
BEGIN
    IF NOT EXISTS(SELECT 1 FROM `__EFMigrationsHistory` WHERE `MigrationId` = '20261216211522_AddTernaryChemicalActivationJpl19') THEN

    INSERT INTO `__EFMigrationsHistory` (`MigrationId`, `ProductVersion`)
    VALUES ('20261216211522_AddTernaryChemicalActivationJpl19', '8.0.10');

    END IF;
END //
DELIMITER ;
CALL MigrationsScript();
DROP PROCEDURE MigrationsScript;

COMMIT;

