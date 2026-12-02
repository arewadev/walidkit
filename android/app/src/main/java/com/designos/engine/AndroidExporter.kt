package com.designos.engine

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.pdf.PdfDocument
import com.designos.model.DesignNode
import com.designos.model.NodeType
import java.io.OutputStream

object AndroidExporter {

    private fun parseColorInt(hex: String, fallback: Int = android.graphics.Color.TRANSPARENT): Int {
        if (hex.isBlank() || hex == "transparent") return fallback
        return try {
            android.graphics.Color.parseColor(hex)
        } catch (_: Exception) {
            fallback
        }
    }

    fun renderFrameToBitmap(frame: DesignNode, allNodes: List<DesignNode>, scale: Float = 2f): Bitmap {
        val w = (frame.width * scale).toInt().coerceAtLeast(1)
        val h = (frame.height * scale).toInt().coerceAtLeast(1)
        val bitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        canvas.scale(scale, scale)

        val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        paint.style = Paint.Style.FILL
        paint.color = parseColorInt(frame.fillHex, android.graphics.Color.DKGRAY)
        canvas.drawRoundRect(
            RectF(0f, 0f, frame.width, frame.height),
            frame.cornerRadius,
            frame.cornerRadius,
            paint
        )

        val children = allNodes.filter { it.parentId == frame.id && it.visible }
        for (node in children) {
            val rect = RectF(node.x, node.y, node.x + node.width, node.y + node.height)
            when (node.type) {
                NodeType.RECT, NodeType.FRAME, NodeType.GROUP -> {
                    paint.style = Paint.Style.FILL
                    paint.color = parseColorInt(node.fillHex)
                    paint.alpha = (node.opacity * 255).toInt()
                    canvas.drawRoundRect(rect, node.cornerRadius, node.cornerRadius, paint)
                }
                NodeType.ELLIPSE -> {
                    paint.style = Paint.Style.FILL
                    paint.color = parseColorInt(node.fillHex)
                    paint.alpha = (node.opacity * 255).toInt()
                    canvas.drawOval(rect, paint)
                }
                NodeType.LINE -> {
                    paint.style = Paint.Style.STROKE
                    paint.strokeWidth = node.strokeWidth.coerceAtLeast(2f)
                    paint.color = parseColorInt(node.strokeHex, android.graphics.Color.GRAY)
                    canvas.drawLine(node.x, node.y, node.x + node.width, node.y + node.height, paint)
                }
                NodeType.TEXT -> {
                    paint.style = Paint.Style.FILL
                    paint.color = parseColorInt(node.textColorHex, android.graphics.Color.WHITE)
                    paint.textSize = node.fontSizeSp
                    canvas.drawText(node.text, node.x, node.y + node.fontSizeSp, paint)
                }
                else -> {}
            }
        }
        return bitmap
    }

    fun exportPng(frame: DesignNode, allNodes: List<DesignNode>, out: OutputStream): Boolean {
        val bmp = renderFrameToBitmap(frame, allNodes, 2f)
        return bmp.compress(Bitmap.CompressFormat.PNG, 100, out)
    }

    fun exportJpg(frame: DesignNode, allNodes: List<DesignNode>, out: OutputStream): Boolean {
        val bmp = renderFrameToBitmap(frame, allNodes, 2f)
        return bmp.compress(Bitmap.CompressFormat.JPEG, 95, out)
    }

    fun exportPdf(frame: DesignNode, allNodes: List<DesignNode>, out: OutputStream) {
        val pdf = PdfDocument()
        val pageInfo = PdfDocument.PageInfo.Builder(
            frame.width.toInt().coerceAtLeast(1),
            frame.height.toInt().coerceAtLeast(1),
            1
        ).create()
        val page = pdf.startPage(pageInfo)
        val bmp = renderFrameToBitmap(frame, allNodes, 1f)
        page.canvas.drawBitmap(bmp, 0f, 0f, null)
        pdf.finishPage(page)
        pdf.writeTo(out)
        pdf.close()
    }

    fun exportSvgString(frame: DesignNode, allNodes: List<DesignNode>): String {
        val sb = StringBuilder()
        sb.append("""<svg xmlns="http://www.w3.org/2000/svg" width="${frame.width}" height="${frame.height}">""")
        sb.append("""<rect width="${frame.width}" height="${frame.height}" rx="${frame.cornerRadius}" fill="${frame.fillHex}"/>""")
        allNodes.filter { it.parentId == frame.id && it.visible }.forEach { node ->
            when (node.type) {
                NodeType.RECT -> sb.append("""<rect x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" rx="${node.cornerRadius}" fill="${node.fillHex}"/>""")
                NodeType.ELLIPSE -> sb.append("""<ellipse cx="${node.x + node.width / 2}" cy="${node.y + node.height / 2}" rx="${node.width / 2}" ry="${node.height / 2}" fill="${node.fillHex}"/>""")
                NodeType.TEXT -> sb.append("""<text x="${node.x}" y="${node.y + node.fontSizeSp}" fill="${node.textColorHex}" font-size="${node.fontSizeSp}">${node.text}</text>""")
                else -> {}
            }
        }
        sb.append("</svg>")
        return sb.toString()
    }
}
