package com.designos.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.designos.engine.parseHexColor
import com.designos.model.DesignNode
import com.designos.model.NodeType

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PrototypePlayerScreen(
    nodes: List<DesignNode>,
    initialFrameId: String,
    onClose: () -> Unit
) {
    var stack by remember { mutableStateOf(listOf(initialFrameId)) }
    val currentId = stack.lastOrNull()
    val frame = nodes.firstOrNull { it.id == currentId }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(frame?.name ?: "Prototype Preview") },
                navigationIcon = {
                    TextButton(
                        enabled = stack.size > 1,
                        onClick = { if (stack.size > 1) stack = stack.dropLast(1) }
                    ) { Text("Back") }
                },
                actions = {
                    TextButton(onClick = onClose) { Text("Exit") }
                }
            )
        }
    ) { padding ->
        Box(
            modifier = Modifier
                .padding(padding)
                .fillMaxSize()
                .background(parseHexColor(frame?.fillHex ?: "#0B0D11"))
        ) {
            if (frame != null) {
                nodes.filter { it.parentId == frame.id && it.visible }.forEach { node ->
                    val mod = Modifier
                        .offset(x = node.x.dp, y = node.y.dp)
                        .size(width = node.width.dp, height = node.height.dp)
                        .clip(if (node.type == NodeType.ELLIPSE) CircleShape else RoundedCornerShape(node.cornerRadius.dp))
                        .let { m ->
                            val target = node.prototype?.targetFrameId
                            if (target != null) m.clickable { stack = stack + target } else m
                        }

                    if (node.type == NodeType.TEXT) {
                        Text(
                            text = node.text,
                            color = parseHexColor(node.textColorHex),
                            fontSize = node.fontSizeSp.sp,
                            modifier = mod
                        )
                    } else {
                        Box(modifier = mod.background(parseHexColor(node.fillHex)))
                    }
                }
            }
        }
    }
}
