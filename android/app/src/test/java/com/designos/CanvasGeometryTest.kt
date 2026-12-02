package com.designos

import androidx.compose.ui.geometry.Offset
import com.designos.engine.CanvasGeometry
import com.designos.model.AutoLayoutSpec
import com.designos.model.DesignNode
import com.designos.model.NodeType
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Test

class CanvasGeometryTest {
    @Test
    fun hitTestReturnsTopmostNodeAtCoordinates() {
        val nodes = listOf(
            DesignNode(id = "back", name = "Back", type = NodeType.RECT, x = 0f, y = 0f, width = 200f, height = 200f),
            DesignNode(id = "front", name = "Front", type = NodeType.RECT, x = 20f, y = 20f, width = 100f, height = 100f)
        )
        val hit = CanvasGeometry.hitTest(nodes, Offset(50f, 50f))
        assertNotNull(hit)
        assertEquals("front", hit?.id)
    }

    @Test
    fun autoLayoutPositionsVerticalChildrenWithGap() {
        val frame = DesignNode(
            id = "f1",
            name = "Frame",
            type = NodeType.FRAME,
            width = 300f,
            height = 600f,
            autoLayout = AutoLayoutSpec(enabled = true, vertical = true, gapDp = 16f, paddingDp = 24f)
        )
        val c1 = DesignNode(id = "c1", name = "Card 1", type = NodeType.RECT, parentId = "f1", height = 60f)
        val c2 = DesignNode(id = "c2", name = "Card 2", type = NodeType.RECT, parentId = "f1", height = 80f)

        val result = CanvasGeometry.applyAutoLayout(listOf(frame, c1, c2), "f1")
        assertEquals(24f, result[1].y, 0.01f)
        assertEquals(100f, result[2].y, 0.01f)
    }
}
