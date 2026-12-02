package com.designos

import com.designos.data.AiAssistantRepository
import com.designos.data.AiResult
import com.designos.data.ProjectBackupManager
import com.designos.engine.AndroidExporter
import com.designos.model.DesignNode
import com.designos.model.DesignProject
import com.designos.model.NodeType
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class OfflineStorageAndExportTest {
    @Test
    fun backupSerializationPreservesAllProjectsAndNodesOffline() {
        val sample = DesignProject(
            id = "p-offline-1",
            name = "Offline Banking UI",
            updatedAtEpochMs = 1764689000000L,
            nodes = listOf(
                DesignNode(id = "f1", name = "Screen 1", type = NodeType.FRAME, width = 412f, height = 915f),
                DesignNode(id = "t1", name = "Title", type = NodeType.TEXT, parentId = "f1", text = "Offline Ready")
            )
        )
        val raw = ProjectBackupManager.serializeProjectsBackup(listOf(sample))
        val restored = ProjectBackupManager.parseProjectsBackup(raw)
        assertEquals(1, restored.size)
        assertEquals("Offline Banking UI", restored[0].name)
        assertEquals(2, restored[0].nodes.size)
        assertEquals("Offline Ready", restored[0].nodes[1].text)
    }

    @Test
    fun offlineSvgExportGeneratesValidVectorDocument() {
        val frame = DesignNode(id = "f1", name = "Artboard", type = NodeType.FRAME, width = 400f, height = 800f, fillHex = "#13161C")
        val rect = DesignNode(id = "r1", name = "Card", type = NodeType.RECT, parentId = "f1", x = 20f, y = 20f, width = 360f, height = 100f, fillHex = "#2563EB")
        val svg = AndroidExporter.exportSvgString(frame, listOf(frame, rect))
        assertTrue(svg.contains("<svg"))
        assertTrue(svg.contains("fill=\"#2563EB\""))
        assertTrue(svg.endsWith("</svg>"))
    }
}
