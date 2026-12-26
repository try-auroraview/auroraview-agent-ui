/**
 * Single-source-of-truth SVG definitions for @auroraview/icons:
 *   - brand: Studio master marks (exact paths from dcc-mcp-desktop / BodyPaint)
 *   - ui: 36 precision 1.5px Studio UI, BodyPaint, Viewport Wall, Browser, & Agent icons
 *   - dcc: 24 custom original MIT workflow emblems (all 49 catalog apps supported via fallback)
 */

export const BRAND_ICONS = {
  "dcc-buddy-mark": {
    title: "DCC Buddy",
    viewBox: "0 0 96 96",
    body: `<path fill="currentColor" fill-rule="evenodd" d="M10 35Q10 14 31 14H64C80 14 88 26 88 43S79 72 61 72H54L34 86V72H31Q10 72 10 51Z M27 36Q27 33 30 33H37Q40 33 40 36V50Q40 53 37 53H30Q27 53 27 50Z M56 43C56 30 71 30 71 43C71 56 56 56 56 43Z"/><path d="M60 82L70 72L80 82L70 92Z" fill="#16B9E6"/>`,
  },
  "dcc-mcp-mark": {
    title: "DCC-MCP",
    viewBox: "0 0 96 96",
    body: `<rect x="0" y="0" width="96" height="96" rx="22" fill="#102544"/><g transform="translate(4.8 4.8) scale(0.9)"><path d="M10 61V26Q10 13 23 13H73Q86 13 86 26V44L71 59V28H25V61Z" fill="#FFFEF8"/><path d="M10 68H44L61 51V69H86Q86 83 72 83H24Q10 83 10 68Z" fill="#16B9E6"/><path d="M38 35L57 43L38 56Z" fill="#FFFEF8"/></g>`,
  },
  "cuemesh-mark": {
    title: "CueMesh",
    viewBox: "0 0 16 16",
    body: `<rect x="0" y="0" width="16" height="16" rx="3.536" fill="#EB5B38"/><g transform="translate(1.205 0.8) scale(0.9)"><path fill="#35212A" d="M14 2 12 4H8C5 4 3 6 3 8s1.6 4 4.5 4H12l-2 2H7.5C3.5 14 1 11.5 1 8s3-6 7-6Z"/><path fill="#FFF0DF" d="M12.5 5 10.5 7H8c-1.1 0-2 .35-2 1s.9 1 2 1h5.5l-2 2H8c-2.4 0-4-1.25-4-3s1.65-3 4-3Z"/></g>`,
  },
  "body-paint-mark": {
    title: "DCC Buddy Paint",
    viewBox: "0 0 96 96",
    body: `<rect x="0" y="0" width="96" height="96" rx="22" fill="#102544"/><path d="M22 66c0-17 12-30 28-30 7 0 13 3 18 7-3 9-10 17-20 21-8 3-17 5-26 2Z" fill="#16B9E6" opacity="0.22"/><path d="M68 22 41 49c-3 3-4 7-3 11 4 1 8 0 11-3l27-27-8-8Z" fill="#FFFEF8"/><path d="M38 60c-6 0-11 4-12 11 7 1 15-1 18-6 1-2 0-5-6-5Z" fill="#16B9E6"/><path d="M24 28h16M24 38h10" stroke="#62C6D2" stroke-width="4" stroke-linecap="round"/>`,
  },
  "auroraview-mark": {
    title: "AuroraView",
    viewBox: "0 0 96 96",
    body: `<rect x="0" y="0" width="96" height="96" rx="22" fill="#18191D"/><path d="M48 18 76 74H62L48 45 34 74H20L48 18Z" fill="#F5F5F7"/><circle cx="48" cy="66" r="6" fill="#7DA2D6"/>`,
  },
  "dcc-buddy-lockup-dark": {
    title: "DCC Buddy",
    viewBox: "0 0 421 96",
    body: `<path fill="#FFFEF8" fill-rule="evenodd" d="M10 35Q10 14 31 14H64C80 14 88 26 88 43S79 72 61 72H54L34 86V72H31Q10 72 10 51Z M27 36Q27 33 30 33H37Q40 33 40 36V50Q40 53 37 53H30Q27 53 27 50Z M56 43C56 30 71 30 71 43C71 56 56 56 56 43Z"/><path d="M60 82L70 72L80 82L70 92Z" fill="#16B9E6"/><g fill="none" stroke="#FFFEF8" stroke-width="6.8" stroke-linecap="butt" stroke-linejoin="round"><g transform="translate(106 32)"><path d="M2 0H11C33 0 33 32 11 32H2Z"/></g><g transform="translate(143 32)"><path d="M26 5C21 -2 1 -4 1 16S21 34 26 27"/></g><g transform="translate(180 32)"><path d="M26 5C21 -2 1 -4 1 16S21 34 26 27"/></g><g transform="translate(232 32)"><path d="M2 0H15C27 0 27 15 15 15H2H16C29 15 29 32 16 32H2Z"/></g><g transform="translate(267 32)"><path d="M2 0V19C2 37 27 37 27 19V0"/></g><g transform="translate(305 32)"><path d="M2 0H11C33 0 33 32 11 32H2Z"/></g><g transform="translate(342 32)"><path d="M2 0H11C33 0 33 32 11 32H2Z"/></g><g transform="translate(379 32)"><path d="M0 0L14.5 17L29 0M14.5 17V32"/></g></g>`,
  },
  "dcc-buddy-lockup-light": {
    title: "DCC Buddy",
    viewBox: "0 0 421 96",
    body: `<path fill="#102544" fill-rule="evenodd" d="M10 35Q10 14 31 14H64C80 14 88 26 88 43S79 72 61 72H54L34 86V72H31Q10 72 10 51Z M27 36Q27 33 30 33H37Q40 33 40 36V50Q40 53 37 53H30Q27 53 27 50Z M56 43C56 30 71 30 71 43C71 56 56 56 56 43Z"/><path d="M60 82L70 72L80 82L70 92Z" fill="#047DA4"/><g fill="none" stroke="#102544" stroke-width="6.8" stroke-linecap="butt" stroke-linejoin="round"><g transform="translate(106 32)"><path d="M2 0H11C33 0 33 32 11 32H2Z"/></g><g transform="translate(143 32)"><path d="M26 5C21 -2 1 -4 1 16S21 34 26 27"/></g><g transform="translate(180 32)"><path d="M26 5C21 -2 1 -4 1 16S21 34 26 27"/></g><g transform="translate(232 32)"><path d="M2 0H15C27 0 27 15 15 15H2H16C29 15 29 32 16 32H2Z"/></g><g transform="translate(267 32)"><path d="M2 0V19C2 37 27 37 27 19V0"/></g><g transform="translate(305 32)"><path d="M2 0H11C33 0 33 32 11 32H2Z"/></g><g transform="translate(342 32)"><path d="M2 0H11C33 0 33 32 11 32H2Z"/></g><g transform="translate(379 32)"><path d="M0 0L14.5 17L29 0M14.5 17V32"/></g></g>`,
  },
  "dcc-buddy-app-icon": {
    title: "DCC Buddy App",
    viewBox: "0 0 96 96",
    body: `<rect x="0" y="0" width="96" height="96" rx="22" fill="#1B1F2B"/><rect x="1.25" y="1.25" width="93.5" height="93.5" rx="20.75" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="1.5"/><path d="M20.2 52.8C20.8 35.8 32.2 23.4 48 23.4C63.8 23.4 75.2 35.8 75.8 52.8C84.2 67.8 68.4 75.6 48 75.6C27.6 75.6 11.8 67.8 20.2 52.8Z" fill="#FFF7EA" stroke="#362532" stroke-width="2.2"/><ellipse cx="36.8" cy="52.4" rx="5.2" ry="6.6" fill="#362532"/><ellipse cx="59.2" cy="52.4" rx="5.2" ry="6.6" fill="#362532"/><circle cx="35.3" cy="50.0" r="1.6" fill="#FFFFFF"/><circle cx="57.7" cy="50.0" r="1.6" fill="#FFFFFF"/><path d="M44.5 59.0Q48 63.2 51.5 59.0" fill="none" stroke="#362532" stroke-width="2.2" stroke-linecap="round"/><path d="M55.4 28.2L72.2 14.2Q75.0 12.0 77.2 14.4L82.6 22.4Q84.4 25.8 78.2 27.4L64.0 38.6Z" fill="#62C6D2" stroke="#362532" stroke-width="2.1"/>`,
  },
};

// 36 precision 1.5px stroke Studio UI, BodyPaint, Viewport, Browser, & Agent tool icons
const S = `fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"`;
export const UI_ICONS = {
  // Creative & BodyPaint tools
  "brush": { title: "Brush", group: "paint", viewBox: "0 0 24 24", body: `<path ${S} d="M18.4 3.6a2.1 2.1 0 0 1 3 3L11 17l-4 1 1-4 10.4-10.4Z"/><path ${S} d="M7 17c-1.8.4-3 1.7-3 3.5 2.5.4 5-.5 6-2.5"/>` },
  "eraser": { title: "Eraser", group: "paint", viewBox: "0 0 24 24", body: `<path ${S} d="m7 20 11.4-11.4a2 2 0 0 0 0-2.8l-2.2-2.2a2 2 0 0 0-2.8 0L3.6 13.4a2 2 0 0 0 0 2.8L7 20Z"/><path ${S} d="M7 20h13M9.5 7.5l7 7"/>` },
  "eyedropper": { title: "Eyedropper", group: "paint", viewBox: "0 0 24 24", body: `<path ${S} d="m14.5 4.5 5 5-9.8 9.8-4.7 1.2 1.2-4.7 8.3-11.3Z"/><path ${S} d="m12 7 5 5M16.5 2.5l5 5"/>` },
  "fill-bucket": { title: "Fill", group: "paint", viewBox: "0 0 24 24", body: `<path ${S} d="m11 4 8 8-7 7a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L11 4Z"/><path ${S} d="M6.5 11.5h11M19 15s2 2.2 2 3.5a2 2 0 0 1-4 0c0-1.3 2-3.5 2-3.5Z"/>` },
  "layers": { title: "Layers", group: "paint", viewBox: "0 0 24 24", body: `<path ${S} d="m12 3 9 4.5-9 4.5-9-4.5L12 3Z"/><path ${S} d="m3 12 9 4.5 9-4.5M3 16.5 12 21l9-4.5"/>` },
  "uv-mesh": { title: "UV Mesh", group: "paint", viewBox: "0 0 24 24", body: `<rect ${S} x="3.5" y="3.5" width="17" height="17" rx="2"/><path ${S} d="M3.5 9.5h17M3.5 15h17M9.5 3.5v17M15 3.5v17"/>` },
  "mirror-axis": { title: "Mirror Symmetry", group: "paint", viewBox: "0 0 24 24", body: `<path ${S} d="M12 3v18" stroke-dasharray="2 2.5"/><path ${S} d="M9 6 4 12l5 6V6ZM15 6l5 6-5 6V6Z"/>` },
  "orbit-3d": { title: "3D Orbit", group: "paint", viewBox: "0 0 24 24", body: `<circle ${S} cx="12" cy="12" r="8"/><ellipse ${S} cx="12" cy="12" rx="8" ry="3.2"/><path ${S} d="M12 4c2.2 2.2 3.2 5 3.2 8s-1 5.8-3.2 8"/>` },
  "camera-reset": { title: "Reset Camera", group: "paint", viewBox: "0 0 24 24", body: `<path ${S} d="M4 9V5h4M20 9V5h-4M4 15v4h4M20 15v4h-4"/><circle ${S} cx="12" cy="12" r="2.5"/>` },
  "paint-mask": { title: "Mask", group: "paint", viewBox: "0 0 24 24", body: `<rect ${S} x="3.5" y="3.5" width="17" height="17" rx="3"/><circle ${S} cx="12" cy="12" r="4.2"/>` },
  "export-bundle": { title: "Export Exchange", group: "paint", viewBox: "0 0 24 24", body: `<path ${S} d="M12 3v11m0-11-4 4m4-4 4 4"/><path ${S} d="M4 14.5v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>` },

  // Live Viewport & Monitor Wall tools
  "monitor-wall": { title: "Monitor Wall", group: "viewport", viewBox: "0 0 24 24", body: `<rect ${S} x="3" y="4" width="8" height="6.5" rx="1.2"/><rect ${S} x="13" y="4" width="8" height="6.5" rx="1.2"/><rect ${S} x="3" y="13" width="8" height="6.5" rx="1.2"/><rect ${S} x="13" y="13" width="8" height="6.5" rx="1.2"/>` },
  "split-grid": { title: "Split Layout", group: "viewport", viewBox: "0 0 24 24", body: `<rect ${S} x="3" y="4" width="18" height="16" rx="2"/><path ${S} d="M11 4v16M11 12h10"/>` },
  "snip-region": { title: "Region Snip", group: "viewport", viewBox: "0 0 24 24", body: `<path ${S} d="M6 3v13a2 2 0 0 0 2 2h13"/><path ${S} d="M3 6h13a2 2 0 0 1 2 2v13"/>` },
  "snapshot-camera": { title: "Capture Frame", group: "viewport", viewBox: "0 0 24 24", body: `<path ${S} d="M4 8.5A2 2 0 0 1 6 6.5h2.2l1.4-2h4.8l1.4 2H18a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-9Z"/><circle ${S} cx="12" cy="13" r="3.2"/>` },
  "live-stream": { title: "Live Signal", group: "viewport", viewBox: "0 0 24 24", body: `<circle cx="12" cy="12" r="2" fill="currentColor"/><path ${S} d="M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.5 5.5a9.2 9.2 0 0 0 0 13M18.5 5.5a9.2 9.2 0 0 1 0 13"/>` },
  "pause-stream": { title: "Pause", group: "viewport", viewBox: "0 0 24 24", body: `<rect ${S} x="6" y="5" width="4" height="14" rx="1"/><rect ${S} x="14" y="5" width="4" height="14" rx="1"/>` },
  "play-stream": { title: "Play", group: "viewport", viewBox: "0 0 24 24", body: `<path ${S} d="m7 5 12 7-12 7V5Z"/>` },
  "zoom-in": { title: "Zoom In", group: "viewport", viewBox: "0 0 24 24", body: `<circle ${S} cx="11" cy="11" r="6.5"/><path ${S} d="m20 20-4.2-4.2M11 8v6M8 11h6"/>` },
  "zoom-out": { title: "Zoom Out", group: "viewport", viewBox: "0 0 24 24", body: `<circle ${S} cx="11" cy="11" r="6.5"/><path ${S} d="m20 20-4.2-4.2M8 11h6"/>` },
  "fit-view": { title: "Fit View", group: "viewport", viewBox: "0 0 24 24", body: `<path ${S} d="M8 4H4v4M16 4h4v4M8 20H4v-4M16 20h4v-4"/>` },
  "remote-display": { title: "Remote Display", group: "viewport", viewBox: "0 0 24 24", body: `<rect ${S} x="3" y="4" width="18" height="12.5" rx="2"/><path ${S} d="M8 20h8M12 16.5V20M9 10.2l2 2 4-4"/>` },
  "handover-control": { title: "Take Control", group: "viewport", viewBox: "0 0 24 24", body: `<path ${S} d="M8 13V6.5a1.3 1.3 0 0 1 2.6 0V11m0-5.5a1.3 1.3 0 0 1 2.6 0V11m0-4a1.3 1.3 0 0 1 2.6 0V12m0-2.5a1.3 1.3 0 0 1 2.6 0V15a6 6 0 0 1-6 6h-1.4a5 5 0 0 1-4.3-2.5L5.2 14a1.3 1.3 0 0 1 2.2-1.4L8 13Z"/>` },

  // Browser enhanced tools
  "element-picker": { title: "Element Picker", group: "browser", viewBox: "0 0 24 24", body: `<path ${S} d="M5 11V6a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v5"/><path ${S} d="m11 11 8 3-3.4 1.4L14 19l-3-8Z"/>` },
  "downloads": { title: "Downloads", group: "browser", viewBox: "0 0 24 24", body: `<path ${S} d="M12 4v11m0 0-4-4m4 4 4-4M4 19h16"/>` },
  "profile-lock": { title: "Profile Auth", group: "browser", viewBox: "0 0 24 24", body: `<rect ${S} x="5" y="11" width="14" height="9" rx="2"/><path ${S} d="M8 11V7.5a4 4 0 0 1 8 0V11"/>` },

  // Agent HUD & Observability tools
  "approval-check": { title: "Approval", group: "agent", viewBox: "0 0 24 24", body: `<path ${S} d="M12 3 5 6v6c0 4.5 3 7.8 7 9 4-1.2 7-4.5 7-9V6l-7-3Z"/><path ${S} d="m9 12 2 2 4-4"/>` },
  "diff-code": { title: "Diff", group: "agent", viewBox: "0 0 24 24", body: `<path ${S} d="M8 7h8M12 3v8M8 17h8M5 12h14" opacity="0.9"/>` },
  "plan-steps": { title: "Plan", group: "agent", viewBox: "0 0 24 24", body: `<path ${S} d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>` },
  "question-spark": { title: "Question", group: "agent", viewBox: "0 0 24 24", body: `<circle ${S} cx="12" cy="12" r="9"/><path ${S} d="M9.5 9.2a2.6 2.6 0 0 1 5 1c0 1.8-2.5 2-2.5 3.6M12 17h.01"/>` },
  "timeline-branch": { title: "Timeline Branch", group: "agent", viewBox: "0 0 24 24", body: `<circle ${S} cx="7" cy="6" r="2.2"/><circle ${S} cx="7" cy="18" r="2.2"/><circle ${S} cx="17" cy="11" r="2.2"/><path ${S} d="M7 8.2v7.6M9.2 6h2.8a3 3 0 0 1 3 3v0"/>` },
  "heatmap-grid": { title: "Heatmap", group: "agent", viewBox: "0 0 24 24", body: `<rect ${S} x="4" y="4" width="4" height="4" rx="1"/><rect ${S} x="10" y="4" width="4" height="4" rx="1"/><rect ${S} x="16" y="4" width="4" height="4" rx="1"/><rect ${S} x="4" y="10" width="4" height="4" rx="1"/><rect ${S} x="10" y="10" width="4" height="4" rx="1"/><rect ${S} x="16" y="10" width="4" height="4" rx="1"/><rect ${S} x="4" y="16" width="4" height="4" rx="1"/><rect ${S} x="10" y="16" width="4" height="4" rx="1"/>` },
  "quota-ring": { title: "Quota Ring", group: "agent", viewBox: "0 0 24 24", body: `<circle ${S} cx="12" cy="12" r="8.5" opacity="0.3"/><path ${S} d="M12 3.5a8.5 8.5 0 1 1-7.4 12.7"/><circle ${S} cx="12" cy="12" r="4.5" opacity="0.5"/>` },
  "spotlight-tour": { title: "Spotlight Guide", group: "agent", viewBox: "0 0 24 24", body: `<circle ${S} cx="12" cy="12" r="4"/><path ${S} d="M12 3v3M12 18v3M3 12h3M18 12h3"/>` },
  "theme-sun": { title: "Light Theme", group: "agent", viewBox: "0 0 24 24", body: `<circle ${S} cx="12" cy="12" r="4"/><path ${S} d="M12 3v2M12 19v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M3 12h2M19 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>` },
  "theme-moon": { title: "Dark Theme", group: "agent", viewBox: "0 0 24 24", body: `<path ${S} d="M19.5 14.2A7.5 7.5 0 0 1 9.8 4.5a7.5 7.5 0 1 0 9.7 9.7Z"/>` },
};

// 24 original geometric MIT DCC workflow marks (each represents the host's core craft motif)
export const DCC_WORKFLOW_ICONS = {
  "maya": { title: "Autodesk Maya", accent: "#4f9aa8", viewBox: "0 0 24 24", body: `<path ${S} d="M5 17 9 7l3 5 3-5 4 10"/><circle cx="9" cy="7" r="1.5" fill="currentColor"/><circle cx="15" cy="7" r="1.5" fill="currentColor"/><circle ${S} cx="12" cy="12" r="1.8"/>` },
  "blender": { title: "Blender", accent: "#c9854c", viewBox: "0 0 24 24", body: `<path ${S} d="M12 4 19 8v8l-7 4-7-4V8l7-4Z"/><circle ${S} cx="12" cy="12" r="3"/><path ${S} d="M12 4v5M19 8l-4.4 2.5M5 8l4.4 2.5"/>` },
  "houdini": { title: "SideFX Houdini", accent: "#c97a4b", viewBox: "0 0 24 24", body: `<path ${S} d="M5 18c2-6 5-10 11-12M7 19c4-3 8-5 12-5"/><circle cx="16" cy="6" r="2" fill="currentColor"/><circle cx="11" cy="11" r="1.4" fill="currentColor"/><circle cx="18" cy="14" r="1.4" fill="currentColor"/>` },
  "unreal": { title: "Unreal Engine", accent: "#6f86b8", viewBox: "0 0 24 24", body: `<circle ${S} cx="12" cy="12" r="8.5"/><path ${S} d="M8.5 8v6.2c0 1.4 1.1 2.3 2.5 2.3 1.2 0 2.2-.7 2.8-1.8V8m0 7.2 1.8 1.3"/>` },
  "unity": { title: "Unity Editor", accent: "#8891a0", viewBox: "0 0 24 24", body: `<path ${S} d="m12 3.5 7 4v8l-7 4-7-4v-8l7-4Z"/><path ${S} d="M12 12V3.5M12 12l7 3.5M12 12l-7 3.5"/>` },
  "3dsmax": { title: "Autodesk 3ds Max", accent: "#4b8ea0", viewBox: "0 0 24 24", body: `<path ${S} d="m12 4 8 4-8 4-8-4 8-4Z"/><path ${S} d="m4 12 8 4 8-4M4 16l8 4 8-4"/>` },
  "c4d": { title: "Cinema 4D", accent: "#5c7fc2", viewBox: "0 0 24 24", body: `<circle ${S} cx="12" cy="12" r="8.2"/><path ${S} d="M15.2 8.2a5.2 5.2 0 1 0 0 7.6"/><circle cx="14.5" cy="12" r="1.6" fill="currentColor"/>` },
  "zbrush": { title: "Maxon ZBrush", accent: "#b56958", viewBox: "0 0 24 24", body: `<path ${S} d="M6 6h12L6 18h12"/><path ${S} d="M9 12h6" opacity="0.65"/>` },
  "nuke": { title: "Foundry Nuke", accent: "#bfa04d", viewBox: "0 0 24 24", body: `<rect ${S} x="4" y="4" width="6" height="5" rx="1"/><rect ${S} x="14" y="4" width="6" height="5" rx="1"/><rect ${S} x="9" y="15" width="6" height="5" rx="1"/><path ${S} d="M7 9v2.5h10V9M12 11.5V15"/>` },
  "body-paint": { title: "DCC Buddy Paint", accent: "#4fa8c4", viewBox: "0 0 24 24", body: `<circle ${S} cx="10.5" cy="13.5" r="6"/><path ${S} d="m13 11 6.5-6.5M17.5 4.5l2 2M10.5 7.5v12M4.5 13.5h12" opacity="0.85"/>` },
  "photoshop": { title: "Adobe Photoshop", accent: "#4e8bc4", viewBox: "0 0 24 24", body: `<rect ${S} x="3.5" y="4.5" width="13" height="12" rx="2"/><path ${S} d="M8.5 19.5h10a2 2 0 0 0 2-2v-9"/>` },
  "substance-painter": { title: "Substance 3D Painter", accent: "#629c76", viewBox: "0 0 24 24", body: `<path ${S} d="M12 3.5 19 7.5v9L12 20.5 5 16.5v-9l7-4Z"/><path ${S} d="M8.5 10.5 15.5 13.5M15.5 9.5 8.5 14.5"/>` },
  "substance-designer": { title: "Substance 3D Designer", accent: "#c2864e", viewBox: "0 0 24 24", body: `<circle ${S} cx="6" cy="7" r="2"/><circle ${S} cx="6" cy="17" r="2"/><circle ${S} cx="18" cy="12" r="2.2"/><path ${S} d="M8 7h4l3.8 4M8 17h4l3.8-4"/>` },
  "godot": { title: "Godot Engine", accent: "#5f8dc4", viewBox: "0 0 24 24", body: `<path ${S} d="M5 9.5c0-3 3.2-5 7-5s7 2 7 5v5.5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V9.5Z"/><circle cx="9.2" cy="12" r="1.4" fill="currentColor"/><circle cx="14.8" cy="12" r="1.4" fill="currentColor"/><path ${S} d="M9 15.5h6"/>` },
  "after-effects": { title: "Adobe After Effects", accent: "#8070bd", viewBox: "0 0 24 24", body: `<path ${S} d="M4 12h16"/><path ${S} d="m12 6 4 6-4 6-4-6 4-6Z"/>` },
  "premiere": { title: "Adobe Premiere Pro", accent: "#886ab8", viewBox: "0 0 24 24", body: `<rect ${S} x="3.5" y="5" width="17" height="4.5" rx="1"/><rect ${S} x="3.5" y="13.5" width="11" height="4.5" rx="1"/><path ${S} d="M14.5 3.5v17"/>` },
  "davinci": { title: "DaVinci Resolve", accent: "#5f91b8", viewBox: "0 0 24 24", body: `<circle ${S} cx="12" cy="7.5" r="3.2"/><circle ${S} cx="7.8" cy="15.2" r="3.2"/><circle ${S} cx="16.2" cy="15.2" r="3.2"/>` },
  "comfyui": { title: "ComfyUI", accent: "#6a91b8", viewBox: "0 0 24 24", body: `<rect ${S} x="3.5" y="5.5" width="6.5" height="5" rx="1.2"/><rect ${S} x="14" y="13.5" width="6.5" height="5" rx="1.2"/><path ${S} d="M10 8c3 0 1 8 4 8"/>` },
  "openusd": { title: "OpenUSD", accent: "#4f8fb8", viewBox: "0 0 24 24", body: `<path ${S} d="m12 4 8 3.5-8 3.5-8-3.5L12 4Z"/><path ${S} d="M6 12.5 12 15l6-2.5M6 16.5 12 19l6-2.5"/>` },
  "renderdoc": { title: "RenderDoc", accent: "#629c7c", viewBox: "0 0 24 24", body: `<path ${S} d="M3.5 12s3.5-6 8.5-6 8.5 6 8.5 6-3.5 6-8.5 6-8.5-6-8.5-6Z"/><circle ${S} cx="12" cy="12" r="2.6"/>` },
  "marvelous": { title: "Marvelous Designer", accent: "#c2934e", viewBox: "0 0 24 24", body: `<path ${S} d="M6 5c4 2 8 2 12 0l1.5 13c-5 2-10 2-15 0L6 5Z"/><path ${S} d="M12 6.5v13"/>` },
  "speedtree": { title: "SpeedTree", accent: "#629c76", viewBox: "0 0 24 24", body: `<path ${S} d="M12 20V7M12 14l5-4M12 11 7 7.5M12 7l2.5-3M12 7 9.5 4"/>` },
  "katana": { title: "Foundry Katana", accent: "#b89b52", viewBox: "0 0 24 24", body: `<path ${S} d="M4 19 19 4M14 5l5 5M6 13l5 5"/>` },
  "rhino": { title: "Rhino 3D", accent: "#7f8c9c", viewBox: "0 0 24 24", body: `<path ${S} d="M4 17C5 9 11 5 20 7c-3 4-4 8-2 11-5-1-10-1-14-1Z"/><circle cx="14.5" cy="9.5" r="1.2" fill="currentColor"/>` },
};
