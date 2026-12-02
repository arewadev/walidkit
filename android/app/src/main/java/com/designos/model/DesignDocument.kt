package com.designos.model

import kotlinx.serialization.Serializable

@Serializable
enum class NodeType {
    FRAME, RECT, ELLIPSE, LINE, TEXT, IMAGE, VECTOR_PATH, GROUP
}

@Serializable
enum class ToolMode {
    SELECT, FRAME, RECT, ELLIPSE, LINE, TEXT, PEN, PENCIL, PAN
}

@Serializable
data class VectorAnchor(
    val x: Float,
    val y: Float,
    val cx1: Float? = null,
    val cy1: Float? = null,
    val cx2: Float? = null,
    val cy2: Float? = null
)

@Serializable
data class AutoLayoutSpec(
    val enabled: Boolean = false,
    val vertical: Boolean = true,
    val gapDp: Float = 12f,
    val paddingDp: Float = 16f
)

@Serializable
data class PrototypeLink(
    val targetFrameId: String,
    val transition: String = "slide-left",
    val durationMs: Int = 280
)

@Serializable
data class DesignNode(
    val id: String,
    val name: String,
    val type: NodeType,
    val parentId: String? = null,
    val x: Float = 0f,
    val y: Float = 0f,
    val width: Float = 120f,
    val height: Float = 48f,
    val rotation: Float = 0f,
    val opacity: Float = 1f,
    val visible: Boolean = true,
    val locked: Boolean = false,
    val fillHex: String = "#2563EB",
    val strokeHex: String = "transparent",
    val strokeWidth: Float = 0f,
    val cornerRadius: Float = 0f,
    val text: String = "",
    val fontSizeSp: Float = 16f,
    val textColorHex: String = "#F8FAFC",
    val vectorPoints: List<VectorAnchor> = emptyList(),
    val closedPath: Boolean = false,
    val autoLayout: AutoLayoutSpec = AutoLayoutSpec(),
    val prototype: PrototypeLink? = null
)

@Serializable
data class DesignProject(
    val id: String,
    val name: String,
    val updatedAtEpochMs: Long,
    val nodes: List<DesignNode>
)
