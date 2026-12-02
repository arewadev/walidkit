package com.designos

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.*
import com.designos.data.ProjectDatabase
import com.designos.data.ProjectEntity
import com.designos.data.RecoveryDraftEntity
import com.designos.model.DesignNode
import com.designos.model.DesignProject
import com.designos.model.NodeType
import com.designos.ui.DashboardScreen
import com.designos.ui.EditorScreen
import com.designos.util.NetworkMonitor
import kotlinx.coroutines.launch
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.util.UUID

class MainActivity : ComponentActivity() {
    private val json = Json { ignoreUnknownKeys = true }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val db = ProjectDatabase.getInstance(applicationContext)
        val dao = db.projectDao()
        val networkMonitor = NetworkMonitor(applicationContext)

        setContent {
            val scope = rememberCoroutineScope()
            val entities by dao.observeAllProjects().collectAsState(initial = emptyList())
            var activeProject by remember { mutableStateOf<DesignProject?>(null) }
            var recoveryDraft by remember { mutableStateOf<RecoveryDraftEntity?>(null) }

            LaunchedEffect(Unit) {
                recoveryDraft = dao.getPendingRecoveryDraft()
                if (dao.getAllProjectsOnce().isEmpty()) {
                    val starter = DesignProject(
                        id = "starter-android",
                        name = "FinPulse Android Wallet",
                        updatedAtEpochMs = System.currentTimeMillis(),
                        nodes = listOf(
                            DesignNode(
                                id = "frame-1",
                                name = "Android Phone Frame",
                                type = NodeType.FRAME,
                                x = 40f,
                                y = 40f,
                                width = 412f,
                                height = 915f,
                                fillHex = "#13161C",
                                cornerRadius = 28f
                            ),
                            DesignNode(
                                id = "card-1",
                                name = "Primary Action",
                                type = NodeType.RECT,
                                parentId = "frame-1",
                                x = 64f,
                                y = 120f,
                                width = 364f,
                                height = 56f,
                                fillHex = "#2563EB",
                                cornerRadius = 14f
                            )
                        )
                    )
                    dao.upsertProject(
                        ProjectEntity(
                            id = starter.id,
                            name = starter.name,
                            updatedAtEpochMs = starter.updatedAtEpochMs,
                            documentJson = json.encodeToString(starter)
                        )
                    )
                }
            }

            val projects = remember(entities) {
                entities.mapNotNull { e ->
                    runCatching { json.decodeFromString<DesignProject>(e.documentJson) }.getOrNull()
                }
            }

            MaterialTheme(colorScheme = darkColorScheme()) {
                val current = activeProject
                if (current == null) {
                    DashboardScreen(
                        projects = projects,
                        recoveryDraft = recoveryDraft,
                        isOnline = networkMonitor.isOnline(),
                        onCreateProject = { title ->
                            val proj = DesignProject(
                                id = UUID.randomUUID().toString(),
                                name = title,
                                updatedAtEpochMs = System.currentTimeMillis(),
                                nodes = listOf(
                                    DesignNode(
                                        id = UUID.randomUUID().toString(),
                                        name = "Phone Frame",
                                        type = NodeType.FRAME,
                                        x = 40f,
                                        y = 40f,
                                        width = 412f,
                                        height = 915f,
                                        fillHex = "#13161C",
                                        cornerRadius = 28f
                                    )
                                )
                            )
                            scope.launch {
                                dao.upsertProject(
                                    ProjectEntity(proj.id, proj.name, proj.updatedAtEpochMs, json.encodeToString(proj))
                                )
                            }
                            activeProject = proj
                        },
                        onOpenProject = { activeProject = it },
                        onDeleteProject = { id -> scope.launch { dao.deleteProject(id) } },
                        onRecoverDraft = {
                            val draft = recoveryDraft ?: return@DashboardScreen
                            runCatching { json.decodeFromString<DesignProject>(draft.documentJson) }
                                .onSuccess { recovered ->
                                    activeProject = recovered
                                    recoveryDraft = null
                                }
                        },
                        onDismissDraft = {
                            scope.launch { dao.clearRecoveryDraft() }
                            recoveryDraft = null
                        },
                        onBackupLocal = { /* Trigger SAF CreateDocument via ActivityResultLauncher */ },
                        onRestoreLocal = { /* Trigger SAF OpenDocument via ActivityResultLauncher */ }
                    )
                } else {
                    EditorScreen(
                        projectName = current.name,
                        initialNodes = current.nodes,
                        onSaveNodes = { updatedNodes ->
                            val updatedProj = current.copy(
                                updatedAtEpochMs = System.currentTimeMillis(),
                                nodes = updatedNodes
                            )
                            activeProject = updatedProj
                            val payload = json.encodeToString(updatedProj)
                            scope.launch {
                                dao.upsertProject(
                                    ProjectEntity(updatedProj.id, updatedProj.name, updatedProj.updatedAtEpochMs, payload)
                                )
                                dao.saveRecoveryDraft(
                                    RecoveryDraftEntity(
                                        projectId = updatedProj.id,
                                        projectName = updatedProj.name,
                                        savedAtEpochMs = updatedProj.updatedAtEpochMs,
                                        documentJson = payload,
                                        dirty = true
                                    )
                                )
                            }
                        }
                    )
                }
            }
        }
    }
}
