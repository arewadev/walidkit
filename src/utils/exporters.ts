import { DesignNode, DesignProject } from '../types/design';
import { getChildren } from './geometry';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderNodeSvg(
  node: DesignNode,
  allNodes: DesignNode[],
  offsetX = 0,
  offsetY = 0,
  defs: string[] = []
): string {
  if (!node.visible) return '';
  const x = node.x - offsetX;
  const y = node.y - offsetY;
  const fillOpacity = node.fill.opacity ?? 1;
  let fillVal = node.fill.color === 'transparent' ? 'none' : node.fill.color;
  if (node.fill.type === 'linear' && node.fill.gradientTo) {
    const gradId = `grad-${node.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
    defs.push(
      `<linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${node.fill.color}"/><stop offset="100%" stop-color="${node.fill.gradientTo}"/></linearGradient>`
    );
    fillVal = `url(#${gradId})`;
  }
  const strokeVal = node.stroke && node.stroke !== 'transparent' ? node.stroke : 'none';
  const strokeW = node.strokeWidth ?? 0;

  let shapeSvg = '';
  if (node.type === 'frame' || node.type === 'rect' || node.type === 'group') {
    shapeSvg = `<rect x="${x}" y="${y}" width="${node.width}" height="${node.height}" rx="${node.cornerRadius}" fill="${fillVal}" fill-opacity="${fillOpacity * node.opacity}" stroke="${strokeVal}" stroke-width="${strokeW}" />`;
  } else if (node.type === 'ellipse') {
    shapeSvg = `<ellipse cx="${x + node.width / 2}" cy="${y + node.height / 2}" rx="${node.width / 2}" ry="${node.height / 2}" fill="${fillVal}" fill-opacity="${fillOpacity * node.opacity}" stroke="${strokeVal}" stroke-width="${strokeW}" />`;
  } else if (node.type === 'line') {
    shapeSvg = `<line x1="${x}" y1="${y}" x2="${x + node.width}" y2="${y + node.height}" stroke="${strokeVal !== 'none' ? strokeVal : fillVal}" stroke-width="${Math.max(1, strokeW)}" opacity="${node.opacity}" />`;
  } else if (node.type === 'text') {
    const fs = node.fontSize ?? 16;
    const fw = node.fontWeight ?? 500;
    const tc = node.textColor ?? '#F8FAFC';
    const anchor = node.textAlign === 'center' ? 'middle' : node.textAlign === 'right' ? 'end' : 'start';
    const tx = node.textAlign === 'center' ? x + node.width / 2 : node.textAlign === 'right' ? x + node.width : x;
    shapeSvg = `<text x="${tx}" y="${y + fs}" fill="${tc}" font-family="${escapeXml(node.fontFamily ?? 'DM Sans')}, sans-serif" font-size="${fs}" font-weight="${fw}" text-anchor="${anchor}" opacity="${node.opacity}">${escapeXml(node.text ?? '')}</text>`;
  } else if (node.type === 'path' && node.svgPath) {
    const vb = node.viewBoxSize;
    if (vb) {
      const sx = node.width / vb;
      const sy = node.height / vb;
      shapeSvg = `<g transform="translate(${x}, ${y}) scale(${sx}, ${sy})"><path d="${node.svgPath}" fill="${fillVal}" stroke="${strokeVal}" stroke-width="${strokeW}" opacity="${node.opacity}" /></g>`;
    } else {
      shapeSvg = `<g transform="translate(${x}, ${y})"><path d="${node.svgPath}" fill="${fillVal}" stroke="${strokeVal}" stroke-width="${strokeW}" opacity="${node.opacity}" /></g>`;
    }
  } else if (node.type === 'image' && node.imageUrl) {
    shapeSvg = `<image href="${escapeXml(node.imageUrl)}" x="${x}" y="${y}" width="${node.width}" height="${node.height}" preserveAspectRatio="xMidYMid slice" opacity="${node.opacity}" />`;
  }

  const children = getChildren(allNodes, node.id);
  const childrenSvg = children.map((c) => renderNodeSvg(c, allNodes, -x, -y, defs)).join('\n  ');
  return [shapeSvg, childrenSvg].filter(Boolean).join('\n  ');
}

export function exportFrameToSvgString(frame: DesignNode, allNodes: DesignNode[]): string {
  const defs: string[] = [];
  const body = renderNodeSvg(frame, allNodes, frame.x, frame.y, defs);
  const defsXml = defs.length > 0 ? `<defs>\n    ${defs.join('\n    ')}\n  </defs>\n  ` : '';
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${frame.width}" height="${frame.height}" viewBox="0 0 ${frame.width} ${frame.height}">\n  ${defsXml}${body}\n</svg>`;
}

async function renderFrameToCanvas(
  frame: DesignNode,
  allNodes: DesignNode[],
  scale = 2,
  fillOpaqueBackground = false
): Promise<HTMLCanvasElement> {
  const svg = exportFrameToSvgString(frame, allNodes);
  const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(frame.width * scale));
      canvas.height = Math.max(1, Math.round(frame.height * scale));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        if (fillOpaqueBackground) {
          ctx.fillStyle = frame.fill.color !== 'transparent' ? frame.fill.color : '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0);
      }
      URL.revokeObjectURL(url);
      resolve(canvas);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

export async function exportFrameToRaster(
  frame: DesignNode,
  allNodes: DesignNode[],
  format: 'png' | 'jpeg',
  scale = 2
): Promise<void> {
  const canvas = await renderFrameToCanvas(frame, allNodes, scale, format === 'jpeg');
  await new Promise<void>((resolve) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          triggerDownload(blob, `${slugify(frame.name)}.${format === 'jpeg' ? 'jpg' : 'png'}`);
        }
        resolve();
      },
      `image/${format}`,
      0.95
    );
  });
}

export async function exportFrameToPdf(frame: DesignNode, allNodes: DesignNode[]): Promise<void> {
  const scale = 2;
  const canvas = await renderFrameToCanvas(frame, allNodes, scale, true);
  const jpegBlob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.94)
  );
  if (!jpegBlob) return;

  const imgBytes = new Uint8Array(await jpegBlob.arrayBuffer());
  const pxW = canvas.width;
  const pxH = canvas.height;
  const ptW = Math.max(1, Math.round(frame.width));
  const ptH = Math.max(1, Math.round(frame.height));

  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let byteLen = 0;

  const pushStr = (s: string) => {
    const b = encoder.encode(s);
    chunks.push(b);
    byteLen += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    byteLen += b.length;
  };

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  offsets[1] = byteLen;
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  offsets[2] = byteLen;
  pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  offsets[3] = byteLen;
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ptW} ${ptH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  offsets[4] = byteLen;
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${pxW} /Height ${pxH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${imgBytes.length} >>\nstream\n`
  );
  pushBytes(imgBytes);
  pushStr('\nendstream\nendobj\n');

  const contentStream = `q\n${ptW} 0 0 ${ptH} 0 0 cm\n/Im0 Do\nQ\n`;
  offsets[5] = byteLen;
  pushStr(`5 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`);

  const xrefStart = byteLen;
  pushStr('xref\n0 6\n0000000000 65535 f \n');
  for (let i = 1; i <= 5; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`);

  const merged = new Uint8Array(byteLen);
  let pos = 0;
  for (const c of chunks) {
    merged.set(c, pos);
    pos += c.length;
  }

  triggerDownload(new Blob([merged], { type: 'application/pdf' }), `${slugify(frame.name)}.pdf`);
}

export function triggerDownload(blob: Blob, filename: string) {
  const a = document.createElement('a');
  const url = URL.createObjectURL(blob);
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportProjectJson(project: DesignProject) {
  const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
  triggerDownload(blob, `${slugify(project.name)}.designos.json`);
}

export function exportWorkspaceBackupFile(payload: unknown) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const stamp = new Date().toISOString().slice(0, 10);
  triggerDownload(blob, `designos-backup-${stamp}.designos-backup.json`);
}

function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'design';
}

function toPascalCase(s: string): string {
  const cleaned = s.replace(/[^a-zA-Z0-9]+/g, ' ').trim();
  if (!cleaned) return 'DesignScreen';
  return cleaned
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('');
}

function hexToComposeColor(hex: string): string {
  if (!hex || hex === 'transparent') return 'Color.Transparent';
  const clean = hex.replace('#', '').toUpperCase();
  if (clean.length === 6) return `Color(0xFF${clean})`;
  if (clean.length === 8) return `Color(0x${clean})`;
  return 'Color(0xFF1E293B)';
}

export function generateJetpackComposeCode(frame: DesignNode, allNodes: DesignNode[]): string {
  const fnName = `${toPascalCase(frame.name)}Screen`;
  const children = getChildren(allNodes, frame.id);

  const childLines = children
    .filter((c) => c.visible)
    .map((c) => {
      if (c.type === 'text') {
        const fw = (c.fontWeight ?? 400) >= 700 ? 'FontWeight.Bold' : (c.fontWeight ?? 400) >= 600 ? 'FontWeight.SemiBold' : 'FontWeight.Normal';
        return `        Text(
            text = "${(c.text ?? '').replace(/"/g, '\\"')}",
            color = ${hexToComposeColor(c.textColor ?? '#FFFFFF')},
            fontSize = ${c.fontSize ?? 14}.sp,
            fontWeight = ${fw},
            modifier = Modifier
                .offset(x = ${Math.round(c.x)}.dp, y = ${Math.round(c.y)}.dp)
                .width(${Math.round(c.width)}.dp)
        )`;
      }
      if (c.type === 'ellipse') {
        return `        Box(
            modifier = Modifier
                .offset(x = ${Math.round(c.x)}.dp, y = ${Math.round(c.y)}.dp)
                .size(width = ${Math.round(c.width)}.dp, height = ${Math.round(c.height)}.dp)
                .clip(CircleShape)
                .background(${hexToComposeColor(c.fill.color)})
        )`;
      }
      const borderPart =
        c.strokeWidth > 0 && c.stroke !== 'transparent'
          ? `\n                .border(${c.strokeWidth}.dp, ${hexToComposeColor(c.stroke)}, RoundedCornerShape(${c.cornerRadius}.dp))`
          : '';
      return `        Box(
            modifier = Modifier
                .offset(x = ${Math.round(c.x)}.dp, y = ${Math.round(c.y)}.dp)
                .size(width = ${Math.round(c.width)}.dp, height = ${Math.round(c.height)}.dp)
                .clip(RoundedCornerShape(${c.cornerRadius}.dp))
                .background(${hexToComposeColor(c.fill.color)})${borderPart}
        )`;
    })
    .join('\n\n');

  return `package com.designos.generated.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

@Composable
fun ${fnName}() {
    Box(
        modifier = Modifier
            .size(width = ${Math.round(frame.width)}.dp, height = ${Math.round(frame.height)}.dp)
            .clip(RoundedCornerShape(${frame.cornerRadius}.dp))
            .background(${hexToComposeColor(frame.fill.color)})
    ) {
${childLines}
    }
}
`;
}

export function generateFlutterCode(frame: DesignNode, allNodes: DesignNode[]): string {
  const clsName = `${toPascalCase(frame.name)}Widget`;
  const children = getChildren(allNodes, frame.id);

  const hexDart = (h: string) => {
    if (!h || h === 'transparent') return 'Colors.transparent';
    return `Color(0xFF${h.replace('#', '').toUpperCase()})`;
  };

  const kids = children
    .filter((c) => c.visible)
    .map((c) => {
      if (c.type === 'text') {
        return `          Positioned(
            left: ${Math.round(c.x)},
            top: ${Math.round(c.y)},
            width: ${Math.round(c.width)},
            child: Text(
              '${(c.text ?? '').replace(/'/g, "\\'")}',
              style: TextStyle(
                color: ${hexDart(c.textColor ?? '#FFFFFF')},
                fontSize: ${c.fontSize ?? 14},
                fontWeight: FontWeight.w${c.fontWeight ?? 500},
              ),
            ),
          ),`;
      }
      return `          Positioned(
            left: ${Math.round(c.x)},
            top: ${Math.round(c.y)},
            width: ${Math.round(c.width)},
            height: ${Math.round(c.height)},
            child: Container(
              decoration: BoxDecoration(
                color: ${hexDart(c.fill.color)},
                borderRadius: BorderRadius.circular(${c.type === 'ellipse' ? 999 : c.cornerRadius}),
              ),
            ),
          ),`;
    })
    .join('\n');

  return `import 'package:flutter/material.dart';

class ${clsName} extends StatelessWidget {
  const ${clsName}({super.key});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: ${Math.round(frame.width)},
      height: ${Math.round(frame.height)},
      decoration: BoxDecoration(
        color: ${hexDart(frame.fill.color)},
        borderRadius: BorderRadius.circular(${frame.cornerRadius}),
      ),
      child: Stack(
        children: [
${kids}
        ],
      ),
    );
  }
}
`;
}

export function generateReactCode(frame: DesignNode, allNodes: DesignNode[]): string {
  const compName = `${toPascalCase(frame.name)}`;
  const children = getChildren(allNodes, frame.id);

  const kids = children
    .filter((c) => c.visible)
    .map((c) => {
      if (c.type === 'text') {
        return `      <div
        style={{
          position: 'absolute',
          left: ${Math.round(c.x)},
          top: ${Math.round(c.y)},
          width: ${Math.round(c.width)},
          color: '${c.textColor ?? '#FFFFFF'}',
          fontSize: ${c.fontSize ?? 14},
          fontWeight: ${c.fontWeight ?? 500},
          textAlign: '${c.textAlign ?? 'left'}',
        }}
      >
        ${c.text ?? ''}
      </div>`;
      }
      return `      <div
        style={{
          position: 'absolute',
          left: ${Math.round(c.x)},
          top: ${Math.round(c.y)},
          width: ${Math.round(c.width)},
          height: ${Math.round(c.height)},
          backgroundColor: '${c.fill.color}',
          borderRadius: ${c.type === 'ellipse' ? "'9999px'" : c.cornerRadius},
          border: '${c.strokeWidth > 0 ? `${c.strokeWidth}px solid ${c.stroke}` : 'none'}',
        }}
      />`;
    })
    .join('\n');

  return `import React from 'react';

export function ${compName}() {
  return (
    <div
      className="relative overflow-hidden"
      style={{
        width: ${Math.round(frame.width)},
        height: ${Math.round(frame.height)},
        backgroundColor: '${frame.fill.color}',
        borderRadius: ${frame.cornerRadius},
      }}
    >
${kids}
    </div>
  );
}
`;
}

export function generateHtmlCssCode(frame: DesignNode, allNodes: DesignNode[]): string {
  const children = getChildren(allNodes, frame.id);
  const htmlItems = children
    .filter((c) => c.visible)
    .map((c, idx) => {
      if (c.type === 'text') {
        return `    <p class="layer-${idx}">${escapeXml(c.text ?? '')}</p>`;
      }
      return `    <div class="layer-${idx}"></div>`;
    })
    .join('\n');

  const cssItems = children
    .filter((c) => c.visible)
    .map((c, idx) => {
      if (c.type === 'text') {
        return `.layer-${idx} {
  position: absolute;
  left: ${Math.round(c.x)}px;
  top: ${Math.round(c.y)}px;
  width: ${Math.round(c.width)}px;
  margin: 0;
  color: ${c.textColor ?? '#FFFFFF'};
  font-size: ${c.fontSize ?? 14}px;
  font-weight: ${c.fontWeight ?? 500};
  text-align: ${c.textAlign ?? 'left'};
}`;
      }
      return `.layer-${idx} {
  position: absolute;
  left: ${Math.round(c.x)}px;
  top: ${Math.round(c.y)}px;
  width: ${Math.round(c.width)}px;
  height: ${Math.round(c.height)}px;
  background: ${c.fill.color};
  border-radius: ${c.type === 'ellipse' ? '50%' : `${c.cornerRadius}px`};
  border: ${c.strokeWidth > 0 ? `${c.strokeWidth}px solid ${c.stroke}` : 'none'};
}`;
    })
    .join('\n\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeXml(frame.name)}</title>
  <style>
    body { margin: 0; display: grid; place-items: center; min-height: 100vh; background: #0b0d11; font-family: system-ui, sans-serif; }
    .artboard {
      position: relative;
      width: ${Math.round(frame.width)}px;
      height: ${Math.round(frame.height)}px;
      background: ${frame.fill.color};
      border-radius: ${frame.cornerRadius}px;
      overflow: hidden;
    }
${cssItems}
  </style>
</head>
<body>
  <div class="artboard">
${htmlItems}
  </div>
</body>
</html>`;
}
