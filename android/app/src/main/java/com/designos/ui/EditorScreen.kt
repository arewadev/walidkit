package com.designos.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.designos.engine.DesignCanvasSurface
import com.designos.model.DesignNode
import com.designos.model.NodeType
import com.designos.model.ToolMode
import java.util.UUID

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun EditorScreen(
    projectName: String,
    initialNodes: List<DesignNode>,
    onSaveNodes: (List<DesignNode>) -> Unit
) {
    var nodes by remember { mutableStateOf(initialNodes) }
    var undoStack by remember { mutableStateOf(listOf<List<DesignNode>>()) }
    var redoStack by remember { mutableStateOf(listOf<List<DesignNode>>()) }
    var selectedId by remember { mutableStateOf<String?>(null) }
    var zoom by remember { mutableFloatStateOf(1f) }
    var pan by remember { mutableStateOf(Offset(60f, 80f)) }
    var toolMode by remember { mutableStateOf(ToolMode.SELECT) }
    var showPropertiesSheet by remember { mutableStateOf(false) }

    fun pushUpdate(next: List<DesignNode>) {
        undoStack = (undoStack + listOf(nodes)).takeLast(30)
        redoStack = emptyList()
        nodes = next
        onSaveNodes(next)
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(projectName, maxLines = 1) },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = Color(0xFF13161C),
                    titleContentColor = Color(0xFFF8FAFC)
                ),
                actions = {
                    TextButton(
                        enabled = undoStack.isNotEmpty(),
                        onClick = {
                            val prev = undoStack.last()
                            undoStack = undoStack.dropLast(1)
                            redoStack = redoStack + listOf(nodes)
                            nodes = prev
                        }
                    ) { Text("Undo") }
                    TextButton(
                        enabled = redoStack.isNotEmpty(),
                        onClick = {
                            val next = redoStack.last()
                            redoStack = redoStack.dropLast(1)
                            undoStack = undoStack + listOf(nodes)
                            nodes = next
                        }
                    ) { Text("Redo") }
                    TextButton(onClick = { showPropertiesSheet = true }) {
                        Text("Inspect")
                    }
                }
            )
        },
        bottomBar = {
            NavigationBar(containerColor = Color(0xFF13161C)) {
                listOf(
                    ToolMode.SELECT to "Select",
                    ToolMode.FRAME to "Frame",
                    ToolMode.RECT to "Rect",
                    ToolMode.TEXT to "Text",
                    ToolMode.PEN to "Pen"
                ).forEach { (mode, label) ->
                    NavigationBarItem(
                        selected = toolMode == mode,
                        onClick = {
                            toolMode = mode
                            if (mode == ToolMode.RECT || mode == ToolMode.FRAME || mode == ToolMode.TEXT) {
                                val id = UUID.randomUUID().toString()
                                val created = DesignNode(
                                    id = id,
                                    name = label,
                                    type = when (mode) {
                                        ToolMode.FRAME -> NodeType.FRAME
                                        ToolMode.TEXT -> NodeType.TEXT
                                        else -> NodeType.RECT
                                    },
                                    x = 40f,
                                    y = 60f,
                                    width = if (mode == ToolMode.FRAME) 412f else 180f,
                                    height = if (mode == ToolMode.FRAME) 915f else 64f,
                                    fillHex = if (mode == ToolMode.FRAME) "#13161C" else "#2563EB",
                                    cornerRadius = 16f,
                                    text = if (mode == ToolMode.TEXT) "Heading" else ""
                                )
                                pushUpdate(nodes + created)
                                selectedId = id
                                toolMode = ToolMode.SELECT
                            }
                        },
                        icon = { Box(Modifier.size(8.dp).background(if (toolMode == mode) Color(0xFF3B82F6) else Color.Gray)) },
                        label = { Text(label) }
                    )
                }
            }
        }
    ) { padding ->
        Box(modifier = Modifier.padding(padding).fillMaxSize()) {
            DesignCanvasSurface(
                nodes = nodes,
                selectedId = selectedId,
                zoom = zoom,
                pan = pan,
                toolMode = toolMode,
                onTransform = { zDelta, pDelta ->
                    zoom = (zoom * zDelta).coerceIn(0.2f, 4f)
                    pan += pDelta
                },
                onSelectNode = { selectedId = it },
                onDragSelected = { delta ->
                    val id = selectedId ?: return@DesignCanvasSurface
                    nodes = nodes.map {
                        if (it.id == id) it.copy(x = it.x + delta.x, y = it.y + delta.y) else it
                    }
                }
            )
        }
    }

    if (showPropertiesSheet) {
        val active = nodes.firstOrNull { it.id == selectedId }
        ModalBottomSheet(onDismissRequest = { showPropertiesSheet = false }) {
            Column(
                modifier = Modifier.fillMaxWidth().padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Text(
                    text = active?.name ?: "No Layer Selected",
                    style = MaterialTheme.typography.titleMedium
                )
                if (active != null) {
                    Text("Position: (${active.x.toInt()}, ${active.y.toInt()}) · Size: ${active.width.toInt()}×${active.height.toInt()}")
                    Button(
                        onClick = {
                            pushUpdate(nodes.filterNot { it.id == active.id })
                            selectedId = null
                            showPropertiesSheet = false
                        },
                        modifier = Modifier.align(Alignment.End)
                    ) {
                        Text("Delete Layer")
                    }
                }
            }
        }
    }
}
