package com.designos.data

import android.content.Context
import android.net.Uri
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase
import com.designos.model.DesignProject
import kotlinx.coroutines.flow.Flow
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.io.File
import java.util.UUID

@Entity(tableName = "design_projects")
data class ProjectEntity(
    @PrimaryKey val id: String,
    val name: String,
    val updatedAtEpochMs: Long,
    val documentJson: String
)

@Entity(tableName = "recovery_drafts")
data class RecoveryDraftEntity(
    @PrimaryKey val id: String = "active_draft",
    val projectId: String,
    val projectName: String,
    val savedAtEpochMs: Long,
    val documentJson: String,
    val dirty: Boolean
)

@Dao
interface ProjectDao {
    @Query("SELECT * FROM design_projects ORDER BY updatedAtEpochMs DESC")
    fun observeAllProjects(): Flow<List<ProjectEntity>>

    @Query("SELECT * FROM design_projects ORDER BY updatedAtEpochMs DESC")
    suspend fun getAllProjectsOnce(): List<ProjectEntity>

    @Query("SELECT * FROM design_projects WHERE id = :id LIMIT 1")
    suspend fun getProjectById(id: String): ProjectEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertProject(entity: ProjectEntity)

    @Query("DELETE FROM design_projects WHERE id = :id")
    suspend fun deleteProject(id: String)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun saveRecoveryDraft(draft: RecoveryDraftEntity)

    @Query("SELECT * FROM recovery_drafts WHERE id = 'active_draft' AND dirty = 1 LIMIT 1")
    suspend fun getPendingRecoveryDraft(): RecoveryDraftEntity?

    @Query("DELETE FROM recovery_drafts")
    suspend fun clearRecoveryDraft()
}

@Database(
    entities = [ProjectEntity::class, RecoveryDraftEntity::class],
    version = 2,
    exportSchema = false
)
abstract class ProjectDatabase : RoomDatabase() {
    abstract fun projectDao(): ProjectDao

    companion object {
        @Volatile
        private var instance: ProjectDatabase? = null

        // Non-destructive migration: preserves existing user projects in design_projects
        private val MIGRATION_1_2 = object : Migration(1, 2) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS recovery_drafts (
                        id TEXT NOT NULL PRIMARY KEY,
                        projectId TEXT NOT NULL,
                        projectName TEXT NOT NULL,
                        savedAtEpochMs INTEGER NOT NULL,
                        documentJson TEXT NOT NULL,
                        dirty INTEGER NOT NULL
                    )
                    """.trimIndent()
                )
            }
        }

        fun getInstance(context: Context): ProjectDatabase {
            return instance ?: synchronized(this) {
                instance ?: Room.databaseBuilder(
                    context.applicationContext,
                    ProjectDatabase::class.java,
                    "designos_projects.db"
                )
                    .addMigrations(MIGRATION_1_2)
                    .build()
                    .also { instance = it }
            }
        }
    }
}

object LocalAssetStorage {
    fun importImageToAppFiles(context: Context, sourceUri: Uri): String? {
        return try {
            val assetsDir = File(context.filesDir, "designos_assets").apply { mkdirs() }
            val outFile = File(assetsDir, "asset_${UUID.randomUUID()}.bin")
            context.contentResolver.openInputStream(sourceUri)?.use { input ->
                outFile.outputStream().use { output ->
                    input.copyTo(output)
                }
            }
            outFile.absolutePath
        } catch (_: Exception) {
            null
        }
    }
}

object ProjectBackupManager {
    private val json = Json { ignoreUnknownKeys = true; prettyPrint = true }

    fun serializeProjectsBackup(projects: List<DesignProject>): String {
        return json.encodeToString(projects)
    }

    fun parseProjectsBackup(rawJson: String): List<DesignProject> {
        return json.decodeFromString(rawJson)
    }
}
