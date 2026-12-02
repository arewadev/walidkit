package com.designos.engine

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.sp
import com.designos.model.DesignNode
import com.designos.model.NodeType
import com.designos.model.ToolMode

object CanvasGeometry {
    fun hitTest(nodes: List<DesignNode>, canvasPoint: Offset): DesignNode? {
        return nodes.asReversed().firstOrNull { node ->
            node.visible &&
                !node.locked &&
                canvasPoint.x >= node.x &&
                canvasPoint.x <= node.x + node.width &&
                canvasPoint.y >= node.y &&
                canvasPoint.y <= node.y + node.height
        }
    }

    fun applyAutoLayout(nodes: List<DesignNode>, frameId: String): List<DesignNode> {
        val frame = nodes.firstOrNull { it.id == frameId } ?: return nodes
        if (!frame.autoLayout.enabled) return nodes
        var cursor = frame.autoLayout.paddingDp
        return nodes.map { node ->
            if (node.parentId != frameId || !node.visible) {
                node
            } else if (frame.autoLayout.vertical) {
                val updated = node.copy(x = frame.autoLayout.paddingDp, y = cursor)
                cursor += node.height + frame.autoLayout.gapDp
                updated
            } else {
                val updated = node.copy(x = cursor, y = frame.autoLayout.paddingDp)
                cursor += node.width + frame.autoLayout.gapDp
                updated
            }
        }
    }
}

fun parseHexColor(hex: String): Color {
    if (hex == "transparent") return Color.Transparent
    return try {
        Color(android.graphics.Color.parseColor(hex))
    } catch (_: Exception) {
        Color(0xFF2563EB)
    }
}

@Composable
fun DesignCanvasSurface(
    nodes: List<DesignNode>,
    selectedId: String?,
    zoom: Float,
    pan: Offset,
    toolMode: ToolMode,
    onTransform: (zoomDelta: Float, panDelta: Offset) -> Unit,
    onSelectNode: (String?) -> Unit,
    onDragSelected: (delta: Offset) -> Unit,
    modifier: Modifier = Modifier
) {
    val textMeasurer = rememberTextMeasurer()

    Canvas(
        modifier = modifier
            .fillMaxSize()
            .background(Color(0xFF0B0D11))
            .pointerInput(zoom, pan, toolMode) {
                detectTransformGestures { _, panChange, zoomChange, _ ->
                    onTransform(zoomChange, panChange)
                }
            }
            .pointerInput(nodes, zoom, pan, toolMode) {
                detectTapGestures { offset ->
                    val worldPt = (offset - pan) / zoom
                    val hit = CanvasGeometry.hitTest(nodes, worldPt)
                    onSelectNode(hit?.id)
                }
            }
            .pointerInput(selectedId, zoom) {
                detectDragGestures { change, dragAmount ->
                    change.consume()
                    if (selectedId != null && toolMode == ToolMode.SELECT) {
                        onDragSelected(dragAmount / zoom)
                    } else {
                        onTransform(1f, dragAmount)
                    }
                }
            }
    ) {
        withTransform({
            translate(pan.x, pan.y)
            scale(zoom, zoom, Offset.Zero)
        }) {
            nodes.filter { it.visible }.forEach { node ->
                val topLeft = Offset(node.x, node.y)
                val boxSize = Size(node.width, node.height)
                val fill = parseHexColor(node.fillHex).copy(alpha = node.opacity)

                when (node.type) {
                    NodeType.FRAME, NodeType.RECT, NodeType.GROUP -> {
                        drawRoundRect(
                            color = fill,
                            topLeft = topLeft,
                            size = boxSize,
                            cornerRadius = CornerRadius(node.cornerRadius, node.cornerRadius)
                        )
                        if (node.strokeWidth > 0f) {
                            drawRoundRect(
                                color = parseHexColor(node.strokeHex),
                                topLeft = topLeft,
                                size = boxSize,
                                cornerRadius = CornerRadius(node.cornerRadius, node.cornerRadius),
                                style = Stroke(width = node.strokeWidth)
                            )
                        }
                    }
                    NodeType.ELLIPSE -> {
                        drawOval(color = fill, topLeft = topLeft, size = boxSize)
                    }
                    NodeType.LINE -> {
                        drawLine(
                            color = parseHexColor(node.strokeHex),
                            start = topLeft,
                            end = Offset(node.x + node.width, node.y + node.height),
                            strokeWidth = node.strokeWidth.coerceAtLeast(2f)
                        )
                    }
                    NodeType.TEXT -> {
                        val measured = textMeasurer.measure(
                            text = node.text,
                            style = TextStyle(
                                color = parseHexColor(node.textColorHex),
                                fontSize = node.fontSizeSp.sp
                            )
                        )
                        drawText(measured, topLeft = topLeft)
                    }
                    NodeType.VECTOR_PATH -> {
                        if (node.vectorPoints.size >= 2) {
                            val path = Path().apply {
                                val first = node.vectorPoints.first()
                                moveTo(node.x + first.x, node.y + first.y)
                                node.vectorPoints.drop(1).forEach { pt ->
                                    if (pt.cx1 != null && pt.cy1 != null) {
                                        quadraticBezierTo(node.x + pt.cx1, node.y + pt.cy1, node.x + pt.x, node.y + pt.y)
                                    } else {
                                        lineTo(node.x + pt.x, node.y + pt.y)
                                    }
                                }
                                if (node.closedPath) close()
                            }
                            drawPath(path, color = parseHexColor(node.strokeHex), style = Stroke(width = 3f))
                        }
                    }
                    NodeType.IMAGE -> {
                        drawRoundRect(
                            color = Color(0xFF1E293B),
                            topLeft = topLeft,
                            size = boxSize,
                            cornerRadius = CornerRadius(node.cornerRadius, node.cornerRadius)
                        )
                    }
                }

                if (node.id == selectedId) {
                    drawRect(
                        color = Color(0xFF3B82F6),
                        topLeft = topLeft,
                        size = boxSize,
                        style = Stroke(width = 2f / zoom)
                    )
                }
            }
        }
    }
}
