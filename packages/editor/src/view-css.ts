import {
  MDZIP_DARK_THEME_CSS,
  MDZIP_LIGHT_THEME_CSS,
  MDZIP_VARIABLES_CSS
} from './theme.js';

const MDZIP_LIGHT_DEFAULTS_CSS = MDZIP_LIGHT_THEME_CSS.replaceAll(
  '--theme-',
  '--mdzip-default-'
);
const MDZIP_DARK_DEFAULTS_CSS = MDZIP_DARK_THEME_CSS.replaceAll(
  '--theme-',
  '--mdzip-default-'
);

export const WORKSPACE_CSS = `
.mdzip-root {
  /* Layout variables */
  --mdz-zoom: 1;
  --nav-pane-width: 280px;
  --editor-pane-offset: 12px;
  --workspace-pane-offset: 0px;
  --split-edit-ratio: 0.5;

  /* Theme variable mappings */
  ${MDZIP_VARIABLES_CSS}

  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 520px;
  background: var(--mdzip-editor-background-color);
  color: var(--mdzip-editor-foreground-color);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  font-size: 13px;
  overflow: hidden;
  box-sizing: border-box;
}

.mdzip-root.toolbar-density-compact {
  --mdzip-density-toolbar-padding: 3px 10px;
  --mdzip-density-toolbar-gap: 4px;
  --mdzip-density-toolbar-start-gap: 8px;
  --mdzip-density-toolbar-group-padding: 2px;
  --mdzip-density-toolbar-button-width: 34px;
  --mdzip-density-toolbar-button-height: 30px;
  --mdzip-density-toolbar-compact-button-size: 28px;
  --mdzip-density-toolbar-icon-size: 15px;
  --mdzip-density-toolbar-icon-large-size: 19px;
  --mdzip-density-toolbar-icon-extra-large-size: 22px;
  --mdzip-density-theme-icon-size: 16px;
  --mdzip-density-format-toolbar-gap: 4px;
  --mdzip-density-format-toolbar-group-gap: 1px;
  --mdzip-density-format-button-size: 28px;
  --mdzip-density-format-menu-button-width: 36px;
  --mdzip-density-format-icon-size: 15px;
}

.mdzip-root.toolbar-density-dense {
  --mdzip-density-toolbar-padding: 2px 8px;
  --mdzip-density-toolbar-gap: 3px;
  --mdzip-density-toolbar-start-gap: 6px;
  --mdzip-density-toolbar-group-padding: 1px;
  --mdzip-density-toolbar-button-width: 30px;
  --mdzip-density-toolbar-button-height: 28px;
  --mdzip-density-toolbar-compact-button-size: 26px;
  --mdzip-density-toolbar-icon-size: 14px;
  --mdzip-density-toolbar-icon-large-size: 18px;
  --mdzip-density-toolbar-icon-extra-large-size: 20px;
  --mdzip-density-theme-icon-size: 15px;
  --mdzip-density-format-toolbar-gap: 3px;
  --mdzip-density-format-toolbar-group-gap: 1px;
  --mdzip-density-format-button-size: 26px;
  --mdzip-density-format-menu-button-width: 34px;
  --mdzip-density-format-icon-size: 14px;
}

.mdzip-root.content-density-compact {
  --mdzip-density-editor-content-padding: 20px 28px;
  --mdzip-density-preview-content-padding: 20px 24px 32px;
}

.mdzip-root.mdzip-theme-light {
  color-scheme: light;
  ${MDZIP_LIGHT_DEFAULTS_CSS}
}

.mdzip-root.mdzip-theme-dark {
  color-scheme: dark;
  ${MDZIP_DARK_DEFAULTS_CSS}
}

.mdzip-root *,
.mdzip-root *::before,
.mdzip-root *::after {
  box-sizing: border-box;
}

.mdzip-root [hidden] {
  display: none !important;
}

.mdzip-root .document-strip {
  display: flex;
  align-items: center;
  gap: 5px;
  min-height: 30px;
  padding: 3px 12px;
  background: var(--mdzip-editor-foreground-color);
  background: rgba(0, 0, 0, 0.05);
  border-bottom: 1px solid var(--mdzip-border-color);
  flex: 0 0 auto;
}

.mdzip-root.mdzip-theme-dark .document-strip {
  background: rgba(255, 255, 255, 0.08);
}

.mdzip-root .toolbar {
  --view-mode-min-left: calc(var(--editor-pane-offset) + 520px);
  --view-mode-max-left: calc(100% - 170px);

  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  column-gap: 12px;
  padding: var(--mdzip-toolbar-padding, var(--mdzip-density-toolbar-padding, 4px 12px));
  background: var(--mdzip-toolbar-background-color);
  border-bottom: 1px solid var(--mdzip-border-color);
  min-height: 48px;
  flex: 0 0 auto;
  position: relative;
  z-index: 5;
}

.mdzip-root .toolbar-left,
.mdzip-root .toolbar-controls {
  display: flex;
  align-items: center;
  min-width: 0;
  gap: var(--mdzip-toolbar-gap, var(--mdzip-density-toolbar-gap, 6px));
}

.mdzip-root .toolbar-start {
  display: flex;
  align-items: center;
  justify-self: start;
  min-width: 0;
  gap: var(--mdzip-toolbar-start-gap, var(--mdzip-density-toolbar-start-gap, 12px));
}

.mdzip-root.navigation-pane-visible {
  --editor-pane-offset: calc(var(--nav-pane-width) + 6px);
  --workspace-pane-offset: calc(var(--nav-pane-width) + 6px);
}

.mdzip-root .toolbar-left {
  flex: 0 0 auto;
  overflow: hidden;
}

.mdzip-root .toolbar-controls {
  grid-column: 3;
  justify-self: end;
  position: relative;
}

.mdzip-root .title-button {
  flex: 1 1 auto;
  border: 0;
  background: transparent;
  padding: 0;
  margin: 0;
  color: var(--mdzip-editor-foreground-color);
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  text-decoration: none;
  cursor: pointer;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mdzip-root .title-button:hover {
  text-decoration: underline;
  text-underline-offset: 2px;
}

.mdzip-root .title-button:disabled {
  color: var(--mdzip-editor-foreground-color);
  text-decoration: none;
  cursor: default;
}

.mdzip-root .title-filename {
  font-weight: 400;
  opacity: 0.6;
}

.mdzip-root .document-info-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 24px;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--mdzip-muted-foreground-color);
  cursor: pointer;
}

.mdzip-root .document-info-button:hover,
.mdzip-root .document-info-button:focus-visible {
  outline: none;
  background: var(--mdzip-control-hover-background-color);
  color: var(--mdzip-control-foreground-color);
}

.mdzip-root .document-info-icon {
  width: 15px;
  height: 15px;
}

.mdzip-root .toolbar-buttons {
  display: flex;
  align-items: center;
  gap: 4px;
  justify-self: center;
  padding: var(--mdzip-toolbar-group-padding, var(--mdzip-density-toolbar-group-padding, 3px));
  border: 1px solid var(--mdzip-widget-border-color);
  border-radius: 8px;
  background: var(--mdzip-widget-background-color);
}

.mdzip-root .view-mode-toggle-group {
  position: absolute;
  left: clamp(
    var(--view-mode-min-left),
    calc((100% + var(--workspace-pane-offset)) / 2),
    var(--view-mode-max-left)
  );
  top: 50%;
  transform: translate(-50%, -50%);
  gap: 2px;
  /* Paint above the edit toolbar (z-index 6) with an opaque surface so any
     residual overlap at unusual widths reads as a clean layered control. */
  z-index: 7;
  background: var(--mdzip-widget-background-color);
}

.mdzip-root .icon-toggle {
  width: var(--mdzip-toolbar-button-width, var(--mdzip-toolbar-button-size, var(--mdzip-density-toolbar-button-width, 42px)));
  height: var(--mdzip-toolbar-button-height, var(--mdzip-toolbar-button-size, var(--mdzip-density-toolbar-button-height, 36px)));
  padding: 0;
  cursor: pointer;
  background: transparent;
  color: var(--mdzip-control-foreground-color);
  border: none;
  border-radius: 5px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.mdzip-root .icon-toggle.active {
  background: var(--mdzip-accent-color);
  color: var(--mdzip-accent-foreground-color);
}

.mdzip-root .icon-toggle:hover:not(.active):not(:disabled) {
  background: var(--mdzip-control-hover-background-color);
}

.mdzip-root .icon-toggle:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.mdzip-root .toggle-icon {
  width: var(--mdzip-toolbar-icon-size, var(--mdzip-density-toolbar-icon-size, 17px));
  height: var(--mdzip-toolbar-icon-size, var(--mdzip-density-toolbar-icon-size, 17px));
  fill: none;
  stroke: currentColor;
}

.mdzip-root .view-mode-toggle {
  position: relative;
  width: var(--mdzip-toolbar-compact-button-size, var(--mdzip-density-toolbar-compact-button-size, 32px));
  height: var(--mdzip-toolbar-compact-button-size, var(--mdzip-density-toolbar-compact-button-size, 32px));
  border-radius: 6px;
  color: var(--mdzip-control-foreground-color);
}

.mdzip-root .view-mode-toggle.active {
  background: var(--mdzip-control-hover-background-color);
  color: var(--mdzip-link-color);
}

.mdzip-root .view-mode-toggle:hover:not(.active):not(:disabled) {
  background: var(--mdzip-control-hover-background-color);
}

.mdzip-root .view-mode-toggle.active:hover:not(:disabled) {
  background: var(--mdzip-control-hover-background-color);
}

.mdzip-root .view-mode-toggle .commandbar-flex-container {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
}

.mdzip-root .view-mode-toggle .toggle-icon {
  width: var(--mdzip-toolbar-icon-large-size, var(--mdzip-density-toolbar-icon-large-size, 1.5em));
  height: var(--mdzip-toolbar-icon-large-size, var(--mdzip-density-toolbar-icon-large-size, 1.5em));
}

.mdzip-root .nav-toggle {
  width: var(--mdzip-toolbar-compact-button-size, var(--mdzip-density-toolbar-compact-button-size, 32px));
  height: var(--mdzip-toolbar-compact-button-size, var(--mdzip-density-toolbar-compact-button-size, 32px));
  border-radius: 6px;
}

.mdzip-root .nav-toggle.active {
  background: var(--mdzip-control-hover-background-color);
  color: var(--mdzip-link-color);
}

.mdzip-root .nav-toggle.convert-mdz-toggle {
  color: var(--mdzip-link-color);
}

.mdzip-root .nav-toggle.convert-mdz-toggle:hover:not(:disabled) {
  background: var(--mdzip-control-hover-background-color);
}

.mdzip-root .nav-toggle .toggle-icon {
  width: var(--mdzip-toolbar-icon-extra-large-size, var(--mdzip-density-toolbar-icon-extra-large-size, 1.9em));
  height: var(--mdzip-toolbar-icon-extra-large-size, var(--mdzip-density-toolbar-icon-extra-large-size, 1.9em));
}

.mdzip-root .zoom-toggle .toggle-icon {
  width: var(--mdzip-toolbar-icon-large-size, var(--mdzip-density-toolbar-icon-large-size, 1.5em));
  height: var(--mdzip-toolbar-icon-large-size, var(--mdzip-density-toolbar-icon-large-size, 1.5em));
}

/* Search, save and zoom match the menus beside them and the layout buttons:
   one compact button size and one icon size, so the icons are evenly spaced. */
.mdzip-root .toolbar-controls > .icon-toggle {
  width: var(--mdzip-toolbar-compact-button-size, var(--mdzip-density-toolbar-compact-button-size, 32px));
  height: var(--mdzip-toolbar-compact-button-size, var(--mdzip-density-toolbar-compact-button-size, 32px));
  border-radius: 6px;
}

.mdzip-root .toolbar-controls > .icon-toggle .toggle-icon {
  width: var(--mdzip-theme-icon-size, var(--mdzip-density-theme-icon-size, 18px));
  height: var(--mdzip-theme-icon-size, var(--mdzip-density-theme-icon-size, 18px));
}

.mdzip-root .zoom-toggle.active {
  background: var(--mdzip-control-hover-background-color);
  color: var(--mdzip-link-color);
}

.mdzip-root .theme-menu,
.mdzip-root .toolbar-menu {
  position: relative;
  display: flex;
  align-items: center;
}

.mdzip-root .theme-menu-toggle,
.mdzip-root .toolbar-menu-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--mdzip-toolbar-compact-button-size, var(--mdzip-density-toolbar-compact-button-size, 32px));
  height: var(--mdzip-toolbar-compact-button-size, var(--mdzip-density-toolbar-compact-button-size, 32px));
  border-radius: 6px;
}

.mdzip-root .theme-menu-toggle.active,
.mdzip-root .toolbar-menu-toggle.active {
  background: var(--mdzip-control-hover-background-color);
  color: var(--mdzip-link-color);
}

/* A host-supplied System icon (systemColorScheme.icon), sized by toggle-icon. */
.mdzip-root .mdzip-host-icon {
  display: inline-flex;
}

.mdzip-root .mdzip-host-icon > svg {
  width: 100%;
  height: 100%;
}

.mdzip-root .theme-menu-icon,
.mdzip-root .toolbar-menu-icon {
  display: inline-flex;
}

.mdzip-root .theme-menu-icon .toggle-icon,
.mdzip-root .toolbar-menu-icon .toggle-icon {
  width: var(--mdzip-theme-icon-size, var(--mdzip-density-theme-icon-size, 18px));
  height: var(--mdzip-theme-icon-size, var(--mdzip-density-theme-icon-size, 18px));
}

.mdzip-root .theme-popover,
.mdzip-root .toolbar-popover {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 20;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 4px;
  border: 1px solid var(--mdzip-widget-border-color);
  border-radius: 7px;
  background: var(--mdzip-widget-background-color);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.18);
}

.mdzip-root .theme-toggle,
.mdzip-root .toolbar-menu-item {
  width: var(--mdzip-toolbar-compact-button-size, var(--mdzip-density-toolbar-compact-button-size, 32px));
  height: var(--mdzip-toolbar-compact-button-size, var(--mdzip-density-toolbar-compact-button-size, 32px));
  border-radius: 6px;
}

.mdzip-root .theme-toggle.active,
.mdzip-root .toolbar-menu-item.active {
  background: var(--mdzip-control-hover-background-color);
  color: var(--mdzip-link-color);
}

.mdzip-root .theme-toggle .toggle-icon,
.mdzip-root .toolbar-menu-item .toggle-icon {
  width: var(--mdzip-theme-icon-size, var(--mdzip-density-theme-icon-size, 18px));
  height: var(--mdzip-theme-icon-size, var(--mdzip-density-theme-icon-size, 18px));
}

.mdzip-root .workspace-shell {
  display: flex;
  flex: 1 1 auto;
  min-height: 0;
}

.mdzip-root.resizing,
.mdzip-root.resizing * {
  cursor: col-resize !important;
  user-select: none;
}

.mdzip-root .nav-pane {
  flex: 0 0 var(--nav-pane-width);
  width: var(--nav-pane-width);
  min-width: 180px;
  max-width: 60vw;
  border-right: 1px solid var(--mdzip-border-color);
  background: var(--mdzip-sidebar-background-color);
  color: var(--mdzip-sidebar-foreground-color);
  overflow: auto;
  transition:
    flex-basis 0.18s ease,
    width 0.18s ease,
    min-width 0.18s ease,
    opacity 0.14s ease,
    border-color 0.18s ease;
}

.mdzip-root .nav-pane.hidden {
  flex-basis: 0;
  width: 0;
  min-width: 0;
  border-right-color: transparent;
  opacity: 0;
  overflow: hidden;
  pointer-events: none;
}

.mdzip-root .nav-resizer {
  position: relative;
  flex: 0 0 6px;
  background: transparent;
  cursor: col-resize;
  opacity: 1;
  transition:
    flex-basis 0.18s ease,
    opacity 0.14s ease;
}

.mdzip-root .nav-resizer.hidden {
  flex-basis: 0;
  opacity: 0;
  pointer-events: none;
}

.mdzip-root .nav-resizer::before,
.mdzip-root .split-resizer::before {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: 2px;
  width: 2px;
  background: transparent;
  transition: background 0.12s ease;
}

.mdzip-root .nav-resizer:hover::before,
.mdzip-root .split-resizer:hover::before {
  background: var(--mdzip-focus-outline-color);
}

.mdzip-root .nav-tree {
  padding: 14px 8px 24px;
}

.mdzip-root .nav-directory {
  margin: 0;
  position: relative;
}

.mdzip-root .nav-directory > summary {
  list-style: none;
  cursor: pointer;
  position: relative;
}

.mdzip-root .nav-directory > summary::-webkit-details-marker {
  display: none;
}

.mdzip-root .nav-directory > summary,
.mdzip-root .nav-file {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  min-height: 34px;
  /* No vertical padding: row height comes from min-height, and zero top/bottom
     padding lets the stretched .nav-indent guide cells fill the full row so the
     per-row rails meet between siblings instead of leaving padding-sized gaps. */
  padding: 0 9px;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 14px;
  text-align: left;
}

.mdzip-root .nav-file {
  cursor: pointer;
}

.mdzip-root .nav-directory > summary:hover,
.mdzip-root .nav-file:hover {
  background: var(--mdzip-hover-background-color);
}

/* Indentation comes from per-row guide cells (.nav-indent), not container
   margins, so each row owns its guide lines. */
.mdzip-root .nav-directory-children {
  position: relative;
}

/* One guide cell per ancestor depth, prepended to each nested row. Fixed width
   gives the indentation; the rails/elbow are painted within the cell at the
   row's own height, so they never overshoot an expanded last subfolder.

   --nav-guide-x positions the rail so it drops straight from the parent
   folder's icon: the icon sits 19px (caret 10px + the 9px row gap) right of its
   disclosure column, and because the per-level step (cell 16px + 9px gap = 25)
   equals the rail-to-icon distance, the same offset keeps every depth aligned. */
.mdzip-root .nav-indent {
  flex: 0 0 16px;
  align-self: stretch;
  position: relative;
  --nav-guide-x: 19px;
}

/* Ancestor column with more siblings below: continuous full-height rail. */
.mdzip-root .nav-indent-rail::before {
  content: "";
  position: absolute;
  left: var(--nav-guide-x);
  top: 0;
  bottom: 0;
  width: 1px;
  background: var(--mdzip-tree-guide-color);
}

/* Connector to this row: vertical down to the row center (elbow └), extended
   full-height for a tee (├) when the row's folder has siblings below. */
.mdzip-root .nav-indent-connector::before {
  content: "";
  position: absolute;
  left: var(--nav-guide-x);
  top: 0;
  height: 50%;
  width: 1px;
  background: var(--mdzip-tree-guide-color);
}

.mdzip-root .nav-indent-connector.nav-indent-continues::before {
  height: 100%;
}

/* Horizontal arm from the connector rail to the row's caret/icon. Reaches the
   disclosure triangle that sits one row-gap past the cell (folders). */
.mdzip-root .nav-indent-connector::after {
  content: "";
  position: absolute;
  left: var(--nav-guide-x);
  right: -9px;
  top: 50%;
  height: 1px;
  background: var(--mdzip-tree-guide-color);
}

/* Files have no disclosure triangle in the caret slot, so extend the arm across
   it (the empty 10px caret plus the 9px row gaps on either side) to meet the
   file icon; folders keep the short arm because their triangle already sits at
   the cell edge. The right offset is measured from the cell edge, so this holds
   regardless of where --nav-guide-x places the rail. */
.mdzip-root .nav-file > .nav-indent-connector::after {
  right: calc(-1 * (10px + 2 * 9px));
}

.mdzip-root .nav-caret {
  position: relative;
  width: 10px;
  flex: 0 0 10px;
  color: var(--mdzip-muted-foreground-color);
}

.mdzip-root .nav-directory > summary .nav-caret::before {
  content: "";
  position: absolute;
  left: 2px;
  top: 50%;
  width: 0;
  height: 0;
  border-top: 4px solid transparent;
  border-bottom: 4px solid transparent;
  border-left: 5px solid currentColor;
  transform: translateY(-50%);
}

.mdzip-root .nav-directory[open] > summary .nav-caret::before {
  transform: translateY(-45%) rotate(90deg);
}

.mdzip-root .nav-folder-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 22px;
  width: 22px;
  height: 22px;
  color: var(--mdzip-control-foreground-color);
}

.mdzip-root .nav-folder-icon svg {
  display: block;
  width: 21px;
  height: 21px;
}

.mdzip-root .nav-directory[open] > summary .nav-folder-icon.closed,
.mdzip-root .nav-directory:not([open]) > summary .nav-folder-icon.open {
  display: none;
}

.mdzip-root .nav-file-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 30px;
  width: 30px;
  height: 24px;
  border: 1px solid var(--mdzip-border-color);
  border-radius: 3px;
  background: var(--mdzip-widget-background-color);
  color: var(--mdzip-muted-foreground-color);
  font-size: 10px;
  font-weight: 700;
  line-height: 1;
}

.mdzip-root .nav-file-icon svg {
  display: block;
}

.mdzip-root .nav-file-icon.markdown svg {
  width: 21px;
  height: 21px;
}

.mdzip-root .nav-file-icon.manifest svg {
  width: 21px;
  height: 21px;
}

.mdzip-root .nav-file-icon.markdown {
  border: 0;
  background: transparent;
}

.mdzip-root .nav-file-icon.manifest {
  border: 0;
  background: transparent;
  color: #d18616;
}

.mdzip-root .nav-file-icon.image {
  border: 0 !important;
  background: transparent !important;
}

.mdzip-root .nav-file-icon.image svg {
  width: 21px;
  height: 21px;
}

.mdzip-root .nav-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mdzip-root .nav-file.current-entry {
  background: var(--mdzip-selection-background-color);
}

.mdzip-root .nav-file.nav-selected,
.mdzip-root .nav-directory > summary.nav-selected {
  background: var(--mdzip-selection-background-color);
  box-shadow: inset 2px 0 0 var(--mdzip-link-color);
}

.mdzip-root .nav-file.current-entry::after {
  content: '';
  width: 10px;
  height: 10px;
  flex: 0 0 10px;
  border-radius: 50%;
  background: var(--mdzip-link-color);
}

.mdzip-root .nav-file.orphaned-asset {
  color: var(--mdzip-muted-foreground-color);
}

.mdzip-root .nav-orphan-button {
  flex: 0 0 22px;
  width: 22px;
  height: 22px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: #9a6700;
  cursor: pointer;
}

.mdzip-root .nav-orphan-button:hover {
  background: rgba(154, 103, 0, 0.12);
}

.mdzip-root .nav-orphan-button svg {
  width: 15px;
  height: 15px;
  fill: currentColor;
}

.mdzip-root .nav-context-menu {
  position: fixed;
  z-index: 200;
  min-width: 190px;
  padding: 4px;
  border: 1px solid var(--mdzip-widget-border-color);
  border-radius: 4px;
  background: var(--mdzip-editor-background-color);
  color: var(--mdzip-editor-foreground-color);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.18);
}

.mdzip-root .nav-context-menu button {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 28px;
  padding: 4px 10px;
  border: none;
  border-radius: 3px;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.mdzip-root .nav-context-menu .nav-menu-icon {
  flex: 0 0 auto;
  width: 16px;
  height: 16px;
  opacity: 0.8;
}

.mdzip-root .nav-context-menu .nav-menu-label {
  flex: 1 1 auto;
}

.mdzip-root .nav-context-menu .nav-menu-shortcut {
  flex: 0 0 auto;
  margin-left: 16px;
  font-size: 0.85em;
  opacity: 0.55;
  font-variant-numeric: tabular-nums;
}

.mdzip-root .nav-context-menu .nav-menu-chevron {
  flex: 0 0 auto;
  width: 14px;
  height: 14px;
  margin-right: -2px;
  opacity: 0.55;
}

.mdzip-root .nav-menu-submenu-wrap {
  position: relative;
}

.mdzip-root .nav-context-submenu {
  position: absolute;
  left: 100%;
  top: -5px;
  display: none;
  min-width: 190px;
  max-height: min(60vh, 420px);
  overflow-y: auto;
  padding: 4px;
  border: 1px solid var(--mdzip-widget-border-color);
  border-radius: 4px;
  background: var(--mdzip-editor-background-color);
  color: var(--mdzip-editor-foreground-color);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.18);
}

.mdzip-root .nav-menu-submenu-wrap.open-left > .nav-context-submenu {
  left: auto;
  right: 100%;
}

.mdzip-root .nav-menu-submenu-wrap:hover > .nav-context-submenu,
.mdzip-root .nav-menu-submenu-wrap:focus-within > .nav-context-submenu {
  display: block;
}

.mdzip-root .nav-context-menu button:hover,
.mdzip-root .nav-context-menu button:focus-visible {
  outline: none;
  background: var(--mdzip-hover-background-color);
}

.mdzip-root .nav-context-menu button:disabled {
  opacity: 0.6;
  cursor: default;
}

.mdzip-root .nav-context-menu button:disabled:hover,
.mdzip-root .nav-context-menu button:disabled:focus-visible {
  background: transparent;
}

.mdzip-root .nav-menu-separator {
  height: 1px;
  margin: 4px 6px;
  background: var(--mdzip-border-color);
}

.mdzip-root .nav-file.entry-point .nav-label {
  font-weight: 600;
}

.mdzip-root .nav-directory.pending-folder > summary {
  opacity: 0.7;
}

.mdzip-root details.nav-directory.drag-over > summary,
.mdzip-root .nav-tree.drag-over {
  background: var(--mdzip-hover-background-color);
  border-radius: 4px;
}

.mdzip-root .title-dialog-actions .danger-action {
  border-color: #b42318;
  background: #b42318;
  color: #ffffff;
}

.mdzip-root .mdzip-tooltip {
  position: fixed;
  z-index: 10000;
  max-width: min(320px, calc(100vw - 16px));
  padding: 5px 8px;
  border: 1px solid var(--mdzip-border-color);
  border-radius: 5px;
  background: var(--mdzip-editor-foreground-color);
  color: var(--mdzip-editor-background-color);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.22);
  font-size: 12px;
  line-height: 1.35;
  /* One line up to max-width, then wraps instead of being cut off. */
  width: max-content;
  white-space: normal;
  pointer-events: none;
}

.mdzip-root .mdzip-copy-toast {
  position: fixed;
  z-index: 10000;
  left: 50%;
  bottom: 20px;
  transform: translateX(-50%);
  max-width: min(320px, calc(100vw - 32px));
  padding: 8px 14px;
  border-radius: 6px;
  background: var(--mdzip-editor-foreground-color);
  color: var(--mdzip-editor-background-color);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.22);
  font-size: 12px;
  line-height: 1.35;
  text-align: center;
  pointer-events: none;
}

/* Outline panel (heading-outline.ts): a table of contents beside the
 * preview. The .mdz-outline rules only use --mdz-outline-* variables for
 * colors, so a host theme can restyle them; here they follow the editor's. */
.mdzip-root .workspace-shell {
  position: relative;
}

.mdzip-root .outline-pane {
  flex: 0 0 var(--mdzip-outline-pane-width, 240px);
  width: var(--mdzip-outline-pane-width, 240px);
  box-sizing: border-box;
  padding: 16px 12px 16px 16px;
  border-left: 1px solid var(--mdzip-border-color);
  background: var(--mdzip-editor-background-color);
  overflow: auto;
  overscroll-behavior: contain;
}

.mdzip-root .outline-pane[hidden] {
  display: none;
}

/* The panel's draggable edge, beside the document on either side. Flex
 * order places the outline (and its edge) right of the document, or with
 * outline-left, between the contents pane and the document. */
.mdzip-root .outline-resizer {
  position: relative;
  flex: 0 0 6px;
  margin: 0 -3px;
  z-index: 2;
  cursor: col-resize;
}

.mdzip-root .outline-resizer::before {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: 2px;
  width: 2px;
  background: transparent;
  transition: background 0.12s ease;
}

.mdzip-root .outline-resizer:hover::before {
  background: var(--mdzip-focus-outline-color);
}

.mdzip-root .outline-pane[hidden] + .outline-resizer {
  display: none;
}

.mdzip-root .nav-pane { order: 0; }
.mdzip-root .nav-resizer { order: 1; }
.mdzip-root .pane-stack { order: 4; }
.mdzip-root .outline-resizer { order: 5; }
.mdzip-root .outline-pane { order: 6; }

.mdzip-root.outline-left .outline-pane {
  order: 2;
  border-left: none;
  border-right: 1px solid var(--mdzip-border-color);
}

.mdzip-root.outline-left .outline-resizer { order: 3; }

.mdzip-root .mdz-outline {
  --mdz-outline-text: var(--mdzip-editor-foreground-color);
  --mdz-outline-muted: var(--mdzip-muted-foreground-color);
  --mdz-outline-rule: var(--mdzip-border-color);
  --mdz-outline-current: var(--mdzip-link-color);
  font-size: 13px;
  line-height: 1.4;
}

.mdzip-root .mdz-outline-title {
  margin: 0 0 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--mdz-outline-text);
}

.mdzip-root .mdz-outline-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.mdzip-root .mdz-outline > .mdz-outline-list {
  border-left: 1px solid var(--mdz-outline-rule);
}

.mdzip-root .mdz-outline-link {
  display: block;
  margin-left: -1px;
  padding: 3px 0 3px 12px;
  border-left: 2px solid transparent;
  color: var(--mdz-outline-muted);
  text-decoration: none;
  overflow-wrap: anywhere;
}

.mdzip-root .mdz-outline-link:hover {
  color: var(--mdz-outline-text);
}

.mdzip-root .mdz-outline-link:focus-visible {
  outline: 2px solid var(--mdzip-focus-outline-color);
  outline-offset: -2px;
}

.mdzip-root .mdz-outline-link.is-current {
  color: var(--mdz-outline-current);
  font-weight: 600;
  border-left-color: var(--mdz-outline-current);
}

.mdzip-root .mdz-outline-list .mdz-outline-list .mdz-outline-link {
  padding-left: 24px;
}

.mdzip-root .mdz-outline-list .mdz-outline-list .mdz-outline-list .mdz-outline-link {
  padding-left: 36px;
}

/* collapse: deeper levels show only under the section being read */
.mdzip-root .mdz-outline.is-collapsible .mdz-outline-item:not(.is-open) > .mdz-outline-list {
  display: none;
}

/* Narrow: the panel floats over the preview instead of taking a column. */
@media (max-width: 760px) {
  .mdzip-root .outline-pane {
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    z-index: 5;
    width: min(var(--mdzip-outline-pane-width, 240px), 80%);
    box-shadow: -8px 0 24px rgba(0, 0, 0, 0.18);
  }
  .mdzip-root.outline-left .outline-pane {
    right: auto;
    left: 0;
    box-shadow: 8px 0 24px rgba(0, 0, 0, 0.18);
  }
  .mdzip-root .outline-resizer {
    display: none;
  }
}

.mdzip-root .pane-stack {
  display: block;
  flex: 1;
  min-width: 0;
  height: 100%;
}

.mdzip-root .pane-stack.split-mode {
  display: flex;
  flex-direction: row;
}

.mdzip-root .pane {
  display: none;
  height: 100%;
  overflow: hidden;
}

.mdzip-root .pane.active {
  display: block;
}

.mdzip-root .pane-stack.split-mode .pane {
  display: block !important;
  min-width: 0;
  height: 100%;
}

.mdzip-root .pane-stack.split-mode .edit-pane {
  flex: 0 0 calc((100% - 6px) * var(--split-edit-ratio));
}

.mdzip-root .pane-stack.split-mode .preview-pane {
  flex: 1 1 auto;
}

.mdzip-root .preview-pane {
  overflow: auto;
  /* Chrome's scroll-anchoring tries to keep the same visible content pinned
   * when a layout shift happens above the viewport (e.g. a chunk reconcile
   * re-rendering a mermaid diagram to a different height, or an image
   * finishing decode) by silently adjusting scrollTop on its own — firing a
   * genuine, non-echo 'scroll' event with no explicit write behind it. The
   * editor/preview scroll-sync listeners can't distinguish that from a real
   * user scroll, so they propagate it to the other pane, whose own
   * anchoring can then react in turn, compounding into a visible jump on
   * the very next edit after a layout-affecting mount. Disabling anchoring
   * here means a layout shift leaves scrollTop exactly where it was
   * instead of "helpfully" moving it.
   */
  overflow-anchor: none;
}

.mdzip-root .preview-pane:focus {
  outline: none;
}

.mdzip-root .entry-pane {
  overflow: auto;
}

.mdzip-root .pane-stack.entry-claimed .edit-pane,
.mdzip-root .pane-stack.entry-claimed .preview-pane,
.mdzip-root .pane-stack.entry-claimed .split-resizer {
  display: none !important;
}

.mdzip-root .edit-pane {
  overflow: hidden;
  flex-direction: column;
}

/* See the matching comment on .preview-pane's overflow-anchor: none — same
 * reasoning applies here. CodeMirror's own line-height re-measurement after
 * an edit can shift content above the viewport too, and native scroll
 * anchoring reacting to that is indistinguishable, from the sync listener's
 * side, from the user actually scrolling.
 */
.mdzip-root .cm-scroller {
  overflow-anchor: none;
}

.mdzip-root .edit-pane.active {
  display: flex;
}

.mdzip-root .pane-stack.split-mode .edit-pane {
  display: flex !important;
}

.mdzip-root .edit-toolbar {
  display: flex;
  align-items: center;
  gap: var(--mdzip-format-toolbar-gap, var(--mdzip-density-format-toolbar-gap, 7px));
  min-height: 32px;
  padding: 0;
  overflow: visible;
  border: 0;
  background: transparent;
  flex: 0 0 auto;
  position: absolute;
  left: var(--editor-pane-offset);
  top: 50%;
  transform: translateY(-50%);
  z-index: 6;
}

.mdzip-root:not(.navigation-pane-visible) .edit-toolbar {
  position: static;
  transform: none;
}

.mdzip-root .edit-toolbar-group {
  display: flex;
  align-items: center;
  gap: var(--mdzip-format-toolbar-group-gap, var(--mdzip-density-format-toolbar-group-gap, 2px));
  flex: 0 0 auto;
}

.mdzip-root .edit-toolbar button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  width: var(--mdzip-format-button-size, var(--mdzip-density-format-button-size, 32px));
  height: var(--mdzip-format-button-size, var(--mdzip-density-format-button-size, 32px));
  padding: 0;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--mdzip-control-foreground-color);
  cursor: pointer;
}

.mdzip-root .edit-toolbar button:hover,
.mdzip-root .edit-toolbar button:focus-visible {
  outline: none;
  background: var(--mdzip-control-hover-background-color);
}

.mdzip-root .edit-toolbar button:focus-visible {
  box-shadow: inset 0 0 0 1px var(--mdzip-focus-outline-color);
}

/* A toggle in the edit toolbar (Show whitespace) while it's on. */
.mdzip-root .edit-toolbar .edit-toolbar-toggle[aria-pressed="true"] {
  background: var(--mdzip-control-hover-background-color);
  color: var(--mdzip-link-color);
}

.mdzip-root .edit-toolbar .format-menu {
  position: relative;
  flex: 0 0 auto;
}

.mdzip-root .edit-toolbar .format-menu-toggle {
  width: var(--mdzip-format-menu-button-width, var(--mdzip-density-format-menu-button-width, 42px));
  gap: 2px;
}

.mdzip-root .edit-toolbar .format-menu-toggle[aria-expanded="true"] {
  background: var(--mdzip-control-hover-background-color);
  box-shadow: inset 0 0 0 1px var(--mdzip-focus-outline-color);
}

.mdzip-root .edit-toolbar .format-menu-popover {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  z-index: 20;
  min-width: 164px;
  padding: 5px;
  border: 1px solid var(--mdzip-widget-border-color);
  border-radius: 7px;
  background: var(--mdzip-widget-background-color);
  color: var(--mdzip-editor-foreground-color);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.24);
}

.mdzip-root .edit-toolbar .format-menu-popover button {
  display: flex;
  justify-content: flex-start;
  gap: 10px;
  width: 100%;
  height: 32px;
  padding: 0 10px;
  border-radius: 4px;
  color: inherit;
  font: inherit;
  white-space: nowrap;
}

.mdzip-root .edit-toolbar .format-menu-popover button:hover,
.mdzip-root .edit-toolbar .format-menu-popover button:focus-visible {
  background: var(--mdzip-control-hover-background-color);
  box-shadow: none;
}

.mdzip-root .edit-toolbar .format-menu-popover strong {
  display: inline-block;
  width: 22px;
  color: var(--mdzip-muted-foreground-color);
  font-size: 11px;
  text-align: center;
}

.mdzip-root .format-icon {
  width: var(--mdzip-format-icon-size, var(--mdzip-density-format-icon-size, 17px));
  height: var(--mdzip-format-icon-size, var(--mdzip-density-format-icon-size, 17px));
  fill: none;
  stroke: currentColor;
}

.mdzip-root .format-chevron {
  width: 12px;
  height: 12px;
  fill: none;
  stroke: currentColor;
}

.mdzip-root .edit-toolbar-divider {
  width: 1px;
  height: 22px;
  background: var(--mdzip-border-color);
  flex: 0 0 auto;
}

.mdzip-root .editor-host {
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
}

.mdzip-root .editor-host .cm-editor {
  height: 100%;
}

/* Validity of the open .json file (#68), under the editor. */
/* Find in the preview (#62): a bar over the top right of the View layout. */
.mdzip-root .pane-stack {
  position: relative;
}

.mdzip-root .preview-find {
  position: absolute;
  top: 8px;
  right: 24px;
  z-index: 6;
  display: flex;
  align-items: center;
  gap: 2px;
  box-sizing: border-box;
  max-width: calc(100% - 40px);
  padding: 4px;
  background: var(--mdzip-widget-background-color, var(--mdzip-editor-background-color));
  color: var(--mdzip-editor-foreground-color);
  border: 1px solid var(--mdzip-widget-border-color, var(--mdzip-border-color));
  border-radius: 6px;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.18);
  font-size: 13px;
}

.mdzip-root .preview-find[hidden] {
  display: none;
}

.mdzip-root .preview-find-input {
  flex: 1 1 200px;
  min-width: 80px;
  width: 220px;
  height: 26px;
  box-sizing: border-box;
  padding: 2px 8px;
  font: inherit;
  color: inherit;
  background: var(--mdzip-editor-background-color);
  border: 1px solid var(--mdzip-border-color);
  border-radius: 4px;
  outline: none;
}

.mdzip-root .preview-find-input:focus {
  border-color: var(--mdzip-focus-outline-color);
}

.mdzip-root .preview-find.no-results .preview-find-input {
  border-color: #cf222e;
}

.mdzip-root .preview-find-count {
  flex: 0 0 auto;
  min-width: 64px;
  padding: 0 6px;
  color: var(--mdzip-muted-foreground-color);
  font-size: 12px;
  text-align: center;
  white-space: nowrap;
}

.mdzip-root .preview-find-button {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  color: var(--mdzip-control-foreground-color);
  background: transparent;
  border: none;
  border-radius: 4px;
  cursor: pointer;
}

.mdzip-root .preview-find-button:hover:not(:disabled) {
  background: var(--mdzip-control-hover-background-color, var(--mdzip-hover-background-color));
}

.mdzip-root .preview-find-button:disabled {
  opacity: 0.4;
  cursor: default;
}

.mdzip-root .preview-find-button[aria-pressed="true"] {
  background: var(--mdzip-accent-color);
  color: var(--mdzip-accent-foreground-color);
}

.mdzip-root .preview-find-icon {
  width: 16px;
  height: 16px;
}

/* Browser find's colors, which read in light and dark alike. */
.mdzip-root ::highlight(mdzip-find) {
  background-color: rgba(255, 214, 0, 0.45);
}

.mdzip-root ::highlight(mdzip-find-current) {
  background-color: #ff9632;
  color: #000000;
}

.mdzip-root .json-status {
  flex: 0 0 auto;
  padding: 3px 10px;
  border-top: 1px solid var(--mdzip-border-color);
  font-size: 12px;
  line-height: 1.4;
  color: var(--mdzip-muted-foreground-color);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mdzip-root .json-status[data-status="warnings"] {
  color: var(--mdzip-warning-color, #8a5a00);
}

.mdzip-root .json-status[data-status="invalid"] {
  color: var(--mdzip-error-color, #b03030);
  background: var(--mdzip-error-background-color, rgba(220, 70, 70, 0.08));
}

.mdzip-root.mdzip-theme-dark .json-status[data-status="warnings"] {
  color: var(--mdzip-warning-color, #e0b050);
}

.mdzip-root.mdzip-theme-dark .json-status[data-status="invalid"] {
  color: var(--mdzip-error-color, #f08080);
}

.mdzip-root .json-status.flash {
  animation: mdzip-json-status-flash 0.9s ease-out;
}

@keyframes mdzip-json-status-flash {
  0%, 40% { box-shadow: inset 0 0 0 2px var(--mdzip-error-color, #b03030); }
  100% { box-shadow: inset 0 0 0 2px transparent; }
}

@media (prefers-reduced-motion: reduce) {
  .mdzip-root .json-status.flash { animation: none; }
}

.mdzip-root .split-resizer {
  display: none;
  position: relative;
  flex: 0 0 6px;
  cursor: col-resize;
}

.mdzip-root .pane-stack.split-mode .split-resizer {
  display: block;
}

.mdzip-root .pane-stack.split-mode .split-resizer::before {
  background: var(--mdzip-border-color);
}

.mdzip-root .pane-stack.split-mode .split-resizer:hover::before {
  background: var(--mdzip-focus-outline-color);
}

.mdzip-root .preview-content {
  max-width: var(--mdzip-preview-content-max-width, calc(900px * var(--mdz-zoom)));
  margin: 0 auto;
  padding: var(--mdzip-preview-content-padding, var(--mdzip-density-preview-content-padding, 36px 32px 48px));
  line-height: 1.55;
  font-size: calc(16px * var(--mdz-zoom));
}

.mdzip-root .preview-content h1,
.mdzip-root .preview-content h2,
.mdzip-root .preview-content h3,
.mdzip-root .preview-content h4,
.mdzip-root .preview-content h5,
.mdzip-root .preview-content h6 {
  color: var(--mdzip-editor-foreground-color);
  margin-top: 1.4em;
  margin-bottom: 0.4em;
  line-height: 1.25;
  /* Going to a heading (outline, #link) leaves this much space above it. */
  scroll-margin-top: 16px;
}

.mdzip-root .preview-content h1 {
  font-size: 2em;
  border-bottom: 1px solid var(--mdzip-border-color);
  padding-bottom: 0.25em;
}

.mdzip-root .preview-content > :first-child {
  margin-top: 0;
}

/* Chunked (progressiveTextRendering) mounting wraps each rendered chunk in
   a mount boundary. display:contents drops it from the box tree so margin
   collapsing and other layout behave exactly as the non-chunked path (one
   flat run of blocks) — but :first-child selector matching still follows
   the real DOM tree regardless of display, so the rule above needs a
   companion for the now one-level-deeper first real content element. */
.mdzip-root .preview-content > .mdzip-chunk {
  display: contents;
}

.mdzip-root .preview-content > .mdzip-chunk:first-child > :first-child {
  margin-top: 0;
}

.mdzip-root .preview-content h2 {
  font-size: 1.5em;
  border-bottom: 1px solid var(--mdzip-border-color);
  padding-bottom: 0.2em;
}

.mdzip-root .preview-content h3 {
  font-size: 1.2em;
}

.mdzip-root .preview-content p {
  margin: 0.8em 0;
}

.mdzip-root .preview-content code {
  font-family: "Cascadia Code", Consolas, monospace;
  font-variant-ligatures: none;
  font-feature-settings: "liga" 0, "calt" 0;
  font-size: 0.9em;
  background: var(--mdzip-code-background-color);
  border: 1px solid var(--mdzip-border-color);
  border-radius: 3px;
  padding: 1px 5px;
}

.mdzip-root .preview-content pre {
  background: var(--mdzip-code-background-color);
  border: 1px solid var(--mdzip-border-color);
  border-radius: 5px;
  padding: 14px 18px;
  overflow-x: auto;
}

.mdzip-root .preview-content pre code {
  background: none;
  border: none;
  padding: 0;
}

/* Built-in code-block chrome (#29): the wrapper owns the outer border/radius
   that .preview-content pre normally draws on itself, so the header sits
   flush above it with no double border. */
.mdzip-root .preview-content .mdzip-code-block {
  margin: 1em 0;
  border: 1px solid var(--mdzip-border-color);
  border-radius: 5px;
  overflow: hidden;
}

.mdzip-root .preview-content .mdzip-code-block pre {
  margin: 0;
  border: none;
  border-radius: 0;
}

.mdzip-root .preview-content .mdzip-code-block-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 3px 6px 3px 12px;
  background: var(--mdzip-widget-background-color);
  border-bottom: 1px solid var(--mdzip-border-color);
}

.mdzip-root .preview-content .mdzip-code-block-lang {
  font-family: "Cascadia Code", Consolas, monospace;
  font-size: 0.75em;
  color: var(--mdzip-muted-foreground-color);
}

.mdzip-root .preview-content .mdzip-code-block-actions {
  display: flex;
  align-items: center;
  gap: 2px;
}

.mdzip-root .preview-content .mdzip-code-block-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: none;
  border-radius: 4px;
  background: none;
  color: var(--mdzip-muted-foreground-color);
  cursor: pointer;
}

.mdzip-root .preview-content .mdzip-code-block-btn:hover {
  background: var(--mdzip-control-hover-background-color);
  color: var(--mdzip-control-foreground-color);
}

.mdzip-root .preview-content .mdzip-code-block-btn:disabled {
  opacity: 0.4;
  cursor: default;
}

.mdzip-root .preview-content .mdzip-code-block-btn:disabled:hover {
  background: none;
}

.mdzip-root .preview-content .mdzip-code-block-btn-copied {
  color: var(--mdzip-accent-color);
}

.mdzip-root .preview-content .mdzip-code-block-icon {
  width: 14px;
  height: 14px;
}

/* Chevron points "forward" (collapsed) vs down (expanded), driven by the
   same aria-expanded state assistive tech reads — no separate visual-only
   state to keep in sync. */
.mdzip-root .preview-content .mdzip-code-block-btn[aria-expanded="false"] .mdzip-code-block-icon {
  transform: rotate(-90deg);
}

.mdzip-root .preview-content .mdzip-code-block-body {
  position: relative;
  transition: max-height 0.2s ease-out;
}

.mdzip-root .preview-content .mdzip-code-block-collapsed .mdzip-code-block-body {
  max-height: 240px;
  overflow: hidden;
}

.mdzip-root .preview-content .mdzip-code-block-collapsed .mdzip-code-block-body::after {
  content: "";
  position: absolute;
  inset: auto 0 0 0;
  height: 48px;
  background: linear-gradient(to bottom, transparent, var(--mdzip-code-background-color));
  pointer-events: none;
}

/* An explicit rule so consecutive rules stay separate (#57); host resets often
   leave hr with no margin, and three in a row read as one thick band. */
.mdzip-root .preview-content hr {
  height: 0;
  margin: 1.5em 0;
  border: 0;
  border-top: 1px solid var(--mdzip-border-color);
}

.mdzip-root .preview-content .footnotes {
  margin-top: 2em;
  padding-top: 0.75em;
  border-top: 1px solid var(--mdzip-border-color);
  font-size: 0.9em;
  color: var(--mdzip-muted-foreground-color);
}

/* Contains the visually hidden "Footnotes" heading below: without a positioned
   ancestor it would be placed against the page, outside the preview's scroll
   area, and make the host page itself scroll. */
.mdzip-root .preview-content .footnotes {
  position: relative;
}

.mdzip-root .preview-content .footnotes .sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.mdzip-root .preview-content sup > a[href^="#footnote-"] {
  text-decoration: none;
}

.mdzip-root .preview-content blockquote {
  border-left: 4px solid var(--mdzip-link-color);
  margin: 1em 0;
  padding: 0.5em 1em;
  color: var(--mdzip-muted-foreground-color);
  background: var(--mdzip-code-background-color);
}

.mdzip-root .preview-content .task-list-item {
  list-style-type: none;
}

.mdzip-root .preview-content .task-list-item-checkbox {
  margin: 0 0.35em 0.2em -1.4em;
  vertical-align: middle;
}

.mdzip-root .preview-content .mdzip-table-scroll {
  width: 100%;
  margin: 1em 0;
  overflow-x: auto;
}

.mdzip-root .preview-content table {
  width: 100%;
  border-collapse: collapse;
  border-spacing: 0;
}

.mdzip-root .preview-content th,
.mdzip-root .preview-content td {
  padding: 8px 12px;
  border: 1px solid var(--mdzip-border-color);
  text-align: left;
  vertical-align: top;
}

/* An empty cell holds a line, as in Word and LibreOffice: with no text it
   has no line box, so a row of empty cells (blank rows in a log or a form)
   was only as tall as its padding. A no-break space as generated content
   gives it the height without changing the cell; it isn't copied. */
.mdzip-root .preview-content th:empty::after,
.mdzip-root .preview-content td:empty::after {
  content: '\\00a0';
}

.mdzip-root .preview-content th {
  background: var(--mdzip-widget-background-color);
  font-weight: 600;
  white-space: nowrap;
}

.mdzip-root .preview-content td code,
.mdzip-root .preview-content th code {
  white-space: nowrap;
}

/* Markdown table alignment (left/center/right column syntax) survives as the
   align attribute on th/td, but that's a presentational HTML hint — the plain
   text-align: left above is a real stylesheet rule and would otherwise always
   win regardless of column position. Right/center-aligned cells are also
   typically short, fixed values (numbers, totals) that read better holding
   their line, unlike left-aligned prose columns, which should wrap to fit
   the pane. */
.mdzip-root .preview-content th[align="left"],
.mdzip-root .preview-content td[align="left"] {
  text-align: left;
}

.mdzip-root .preview-content th[align="center"],
.mdzip-root .preview-content td[align="center"] {
  text-align: center;
  white-space: nowrap;
}

.mdzip-root .preview-content th[align="right"],
.mdzip-root .preview-content td[align="right"] {
  text-align: right;
  white-space: nowrap;
}

.mdzip-root .preview-content td:last-child:not([align="center"]):not([align="right"]) {
  min-width: 220px;
  max-width: 320px;
}

.mdzip-root .preview-content tbody tr:nth-child(even) {
  background: var(--mdzip-hover-background-color);
}

.mdzip-root .preview-content img {
  max-width: 100%;
  height: auto;
  border-radius: 4px;
}

.mdzip-root .preview-content img.mdzip-image-left,
.mdzip-root .preview-content img.mdzip-image-wrap-left {
  float: left;
  margin: 0.25em 1em 0.75em 0;
}

.mdzip-root .preview-content img.mdzip-image-right,
.mdzip-root .preview-content img.mdzip-image-wrap-right {
  float: right;
  margin: 0.25em 0 0.75em 1em;
}

.mdzip-root .preview-content img.mdzip-image-center {
  display: block;
  margin-left: auto;
  margin-right: auto;
}

/* Stands in for an image of a raw .drawio diagram, which the preview can't draw yet. */
.mdzip-root .preview-content .mdzip-drawio-placeholder {
  display: flex;
  gap: 0.85em;
  align-items: flex-start;
  max-width: 40em;
  margin: 0.75em 0;
  padding: 0.85em 1em;
  border: 1px dashed var(--mdzip-border-color);
  border-radius: 6px;
  background: var(--mdzip-code-background-color);
  color: var(--mdzip-editor-foreground-color);
  font-size: 0.92em;
  line-height: 1.5;
}

.mdzip-root .preview-content .mdzip-drawio-placeholder-icon {
  flex: 0 0 auto;
  display: inline-flex;
  color: var(--mdzip-muted-foreground-color);
  padding-top: 0.1em;
}

.mdzip-root .preview-content .mdzip-drawio-placeholder-body {
  display: flex;
  flex-direction: column;
  gap: 0.2em;
  min-width: 0;
}

.mdzip-root .preview-content .mdzip-drawio-placeholder-file {
  color: var(--mdzip-muted-foreground-color);
  font-size: 0.92em;
  overflow-wrap: anywhere;
}

.mdzip-root .preview-content .mdzip-drawio-placeholder-text {
  margin-top: 0.25em;
}

.mdzip-root .preview-content .mdzip-drawio-placeholder-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5em;
  margin-top: 0.5em;
}

.mdzip-root .preview-content .mdzip-drawio-placeholder-hint {
  margin-top: 0.35em;
  color: var(--mdzip-muted-foreground-color);
  font-size: 0.92em;
}

.mdzip-root .preview-content .mdzip-drawio-placeholder-action {
  font: inherit;
  font-size: 0.95em;
  padding: 0.3em 0.85em;
  border: 1px solid var(--mdzip-border-color);
  border-radius: 4px;
  background: var(--mdzip-editor-background-color);
  color: var(--mdzip-editor-foreground-color);
  cursor: pointer;
}

.mdzip-root .preview-content .mdzip-drawio-placeholder-action:hover {
  background: var(--mdzip-control-hover-background-color);
}

.mdzip-root .preview-content .mdzip-drawio-placeholder-action:focus-visible {
  outline: 2px solid var(--mdzip-focus-outline-color);
  outline-offset: 1px;
}

/* In place of a file the preview can't show: what it is, and what you can do with it. */
.mdzip-root .preview-content .mdzip-file-card {
  display: flex;
  gap: 1em;
  align-items: flex-start;
  max-width: 40em;
  padding: 1em 1.15em;
  border: 1px solid var(--mdzip-border-color);
  border-radius: 6px;
  background: var(--mdzip-widget-background-color);
  color: var(--mdzip-editor-foreground-color);
  line-height: 1.5;
}

.mdzip-root .preview-content .mdzip-file-card-icon {
  flex: 0 0 auto;
  display: inline-flex;
  color: var(--mdzip-muted-foreground-color);
}

.mdzip-root .preview-content .mdzip-file-card-body {
  display: flex;
  flex-direction: column;
  gap: 0.2em;
  min-width: 0;
}

.mdzip-root .preview-content .mdzip-file-card-title {
  font-size: 1.05em;
  overflow-wrap: anywhere;
}

.mdzip-root .preview-content .mdzip-file-card-file,
.mdzip-root .preview-content .mdzip-file-card-text {
  color: var(--mdzip-muted-foreground-color);
  font-size: 0.92em;
  overflow-wrap: anywhere;
}

.mdzip-root .preview-content .mdzip-file-card-note {
  margin-top: 0.25em;
  font-size: 0.92em;
}

.mdzip-root .preview-content .mdzip-file-card-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5em;
  margin-top: 0.65em;
}

.mdzip-root .preview-content .mdzip-file-card-action {
  font: inherit;
  font-size: 0.92em;
  padding: 0.3em 0.85em;
  border: 1px solid var(--mdzip-border-color);
  border-radius: 4px;
  background: var(--mdzip-editor-background-color);
  color: var(--mdzip-editor-foreground-color);
  cursor: pointer;
}

.mdzip-root .preview-content .mdzip-file-card-explain {
  margin: 0.75em 0 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.3em;
  color: var(--mdzip-muted-foreground-color);
  font-size: 0.9em;
}

.mdzip-root .preview-content .mdzip-file-card-explain strong {
  color: var(--mdzip-editor-foreground-color);
  font-weight: 600;
}

.mdzip-root .preview-content .mdzip-file-card-help {
  align-self: flex-start;
  margin-top: 0.6em;
  padding: 0;
  border: 0;
  background: none;
  color: var(--mdzip-link-color);
  font: inherit;
  font-size: 0.9em;
  text-decoration: underline;
  cursor: pointer;
}

.mdzip-root .preview-content .mdzip-file-card-help:focus-visible {
  outline: 2px solid var(--mdzip-focus-outline-color);
  outline-offset: 2px;
}

.mdzip-root .preview-content .mdzip-file-card-action:hover {
  background: var(--mdzip-control-hover-background-color);
}

.mdzip-root .preview-content .mdzip-file-card-action.mdzip-file-card-primary {
  border-color: var(--mdzip-accent-color);
  background: var(--mdzip-accent-color);
  color: var(--mdzip-accent-foreground-color);
}

.mdzip-root .preview-content .mdzip-file-card-action.mdzip-file-card-primary:hover {
  filter: brightness(1.08);
}

.mdzip-root .preview-content .mdzip-file-card-action:focus-visible {
  outline: 2px solid var(--mdzip-focus-outline-color);
  outline-offset: 1px;
}

/* A video player (an image reference to a video file, or a raw <video>), with
   the host's file actions in a bar under it. */
.mdzip-root .preview-content .mdzip-video-frame {
  display: block;
  max-width: 100%;
  margin: 0.75em 0;
}

.mdzip-root .preview-content .mdzip-video-frame video {
  display: block;
  max-width: 100%;
  height: auto;
  border-radius: 6px;
  background: #000;
}

/* Not loaded yet (a large file waiting for its Load button): keep a 16:9 box,
   showing the poster if it has one; a click on it loads and plays the video. */
.mdzip-root .preview-content .mdzip-video-frame-waiting video {
  width: 40em;
  aspect-ratio: 16 / 9;
  cursor: pointer;
}

.mdzip-root .preview-content .mdzip-video-frame-unplayable video {
  display: none;
}

.mdzip-root .preview-content .mdzip-video-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5em;
  margin-top: 0.4em;
  font-size: 0.92em;
}

.mdzip-root .preview-content .mdzip-video-bar-status {
  color: var(--mdzip-muted-foreground-color);
}

.mdzip-root .preview-content .mdzip-video-bar-status:empty {
  display: none;
}

.mdzip-root .preview-content .mdzip-video-frame-card {
  display: flex;
  flex-direction: column;
  gap: 0.2em;
  max-width: 40em;
  padding: 0.85em 1em;
  border: 1px dashed var(--mdzip-border-color);
  border-radius: 6px;
  background: var(--mdzip-code-background-color);
  color: var(--mdzip-editor-foreground-color);
  font-size: 0.92em;
  line-height: 1.5;
}

.mdzip-root .preview-content .mdzip-video-frame-file {
  color: var(--mdzip-muted-foreground-color);
  font-size: 0.92em;
  overflow-wrap: anywhere;
}

.mdzip-root .preview-content .mdzip-video-frame-text {
  margin-top: 0.25em;
}

.mdzip-root .preview-content .mdzip-video-frame-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5em;
  margin-top: 0.5em;
}

.mdzip-root .preview-content .mdzip-video-bar-action {
  font: inherit;
  font-size: 0.95em;
  padding: 0.3em 0.85em;
  border: 1px solid var(--mdzip-border-color);
  border-radius: 4px;
  background: var(--mdzip-editor-background-color);
  color: var(--mdzip-editor-foreground-color);
  cursor: pointer;
}

.mdzip-root .preview-content .mdzip-video-bar-action:hover {
  background: var(--mdzip-control-hover-background-color);
}

.mdzip-root .preview-content .mdzip-video-bar-action:disabled {
  opacity: 0.6;
  cursor: default;
}

.mdzip-root .preview-content .mdzip-video-bar-action:focus-visible {
  outline: 2px solid var(--mdzip-focus-outline-color);
  outline-offset: 1px;
}

/* Progressive image hydration. Each archive image mounts inside a collapsed
   slot so the text stays compact and immediately readable; when the image
   resolves, the slot eases open (0fr -> 1fr) to the height reserved from its
   sniffed dimensions, in a single slide, and the pixels drop into the exact
   box with no further reflow. */
.mdzip-root .preview-content .mdzip-image-slot {
  display: inline-grid;
  grid-template-rows: 0fr;
  overflow: hidden;
  vertical-align: bottom;
  transition: grid-template-rows 0.28s ease;
}

.mdzip-root .preview-content .mdzip-image-slot.mdzip-image-open {
  grid-template-rows: 1fr;
}

.mdzip-root .preview-content .mdzip-image-slot.mdzip-image-animation-off {
  transition: none;
}

.mdzip-root .preview-content .mdzip-image-slot > img {
  min-height: 0;
}

.mdzip-root .preview-content .mdzip-image-slot.mdzip-image-align-left {
  float: left;
  margin: 0.25em 1em 0.75em 0;
}

.mdzip-root .preview-content .mdzip-image-slot.mdzip-image-align-right {
  float: right;
  margin: 0.25em 0 0.75em 1em;
}

.mdzip-root .preview-content img.mdzip-image-loading {
  background: var(--mdzip-control-background-color, rgba(127, 127, 127, 0.12));
  animation: mdzip-image-pulse 1.2s ease-in-out infinite;
}

@keyframes mdzip-image-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.55; }
}

@media (prefers-reduced-motion: reduce) {
  .mdzip-root .preview-content .mdzip-code-block-body {
    transition: none;
  }
  .mdzip-root .preview-content .mdzip-image-slot {
    transition: none;
  }
  .mdzip-root .preview-content img.mdzip-image-loading {
    animation: none;
  }
}

.mdzip-root .preview-content .mdzip-frontmatter {
  margin: 0 0 1em 0;
  border: 1px solid var(--mdzip-border-color);
  border-radius: 5px;
  overflow: hidden;
}

.mdzip-root .preview-content .mdzip-frontmatter-summary {
  padding: 6px 12px;
  background: var(--mdzip-widget-background-color);
  color: var(--mdzip-muted-foreground-color);
  font-size: 0.8em;
  border-bottom: 1px solid var(--mdzip-border-color);
}

/* Only the collapsible (<details>) variant is interactive — the static
   variant's header is a plain <div>, never clickable. */
.mdzip-root .preview-content details.mdzip-frontmatter > .mdzip-frontmatter-summary {
  cursor: pointer;
  user-select: none;
}

.mdzip-root .preview-content .mdzip-frontmatter-table {
  width: 100%;
  border-collapse: collapse;
}

.mdzip-root .preview-content .mdzip-frontmatter-table th,
.mdzip-root .preview-content .mdzip-frontmatter-table td {
  padding: 4px 12px;
  border: none;
  text-align: left;
  vertical-align: top;
  font-size: 0.85em;
}

.mdzip-root .preview-content .mdzip-frontmatter-table th {
  width: 1%;
  white-space: nowrap;
  color: var(--mdzip-muted-foreground-color);
  font-weight: 600;
  background: none;
}

.mdzip-root .preview-content .mdzip-mermaid {
  display: flex;
  justify-content: center;
  margin: 1em 0;
}

.mdzip-root .preview-content .mdzip-mermaid > svg {
  max-width: 100%;
  height: auto;
}

.mdzip-root .preview-content .mdzip-mermaid-error {
  margin: 1em 0;
  padding: 0.75em 1em;
  border-radius: 6px;
  border: 1px solid var(--mdzip-error-border-color, rgba(220, 70, 70, 0.5));
  background: var(--mdzip-error-background-color, rgba(220, 70, 70, 0.08));
  color: var(--mdzip-error-color, #b03030);
  font-family: "Cascadia Code", Consolas, monospace;
  font-size: 0.85em;
  white-space: pre-wrap;
  word-break: break-word;
}

/* A formula KaTeX couldn't draw: its source, and why. */
.mdzip-root .preview-content .mdzip-math-error {
  color: var(--mdzip-error-color, #b03030);
  white-space: pre-wrap;
  word-break: break-word;
}

.mdzip-root.mdzip-theme-dark .preview-content .mdzip-math-error {
  color: var(--mdzip-error-color, #f08080);
}

.mdzip-root .preview-content div.mdzip-math-error {
  margin: 1em 0;
  padding: 0.75em 1em;
  border-radius: 6px;
  border: 1px solid var(--mdzip-error-border-color, rgba(220, 70, 70, 0.5));
  background: var(--mdzip-error-background-color, rgba(220, 70, 70, 0.08));
}

.mdzip-root .preview-content div.mdzip-math-error > code {
  display: block;
  padding: 0;
  border: none;
  background: none;
  color: inherit;
}

.mdzip-root .preview-content div.mdzip-math-error > small {
  display: block;
  margin-top: 0.5em;
}

/* The manifest as a form (View layout of manifest.json). */
.mdzip-root .mdzip-manifest-form {
  max-width: 640px;
  margin: 0 auto;
  font-size: calc(15px * var(--mdz-zoom, 1));
  line-height: 1.45;
  color: var(--mdzip-editor-foreground-color);
}

.mdzip-root .mdzip-manifest-form .mmf-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

/* In Split the JSON is already beside the form. */
.mdzip-root .pane-stack.split-mode .mdzip-manifest-form .mmf-header .mmf-link {
  display: none;
}

.mdzip-root .mdzip-manifest-form .mmf-title {
  margin: 0;
  padding: 0;
  border: 0;
  font-size: 1.4em;
  font-weight: 600;
}

.mdzip-root .mdzip-manifest-form .mmf-summary {
  margin: 6px 0 18px;
  padding: 6px 10px;
  border-radius: 5px;
  font-size: 0.9em;
  color: var(--mdzip-muted-foreground-color);
  background: var(--mdzip-secondary-background-color, transparent);
}

.mdzip-root .mdzip-manifest-form .mmf-summary[data-status="warnings"] {
  color: var(--mdzip-warning-color, #8a5a00);
}

.mdzip-root .mdzip-manifest-form .mmf-summary[data-status="invalid"] {
  color: var(--mdzip-error-color, #b03030);
  background: var(--mdzip-error-background-color, rgba(220, 70, 70, 0.08));
}

.mdzip-root .mdzip-manifest-form .mmf-summary.flash {
  animation: mdzip-json-status-flash 0.9s ease-out;
}

.mdzip-root .mdzip-manifest-form .mmf-notice {
  padding: 12px 14px;
  border: 1px solid var(--mdzip-error-border-color, var(--mdzip-border-color));
  border-radius: 6px;
  background: var(--mdzip-error-background-color, rgba(220, 70, 70, 0.08));
}

.mdzip-root .mdzip-manifest-form .mmf-notice p {
  margin: 0 0 10px;
}

.mdzip-root .mdzip-manifest-form .mmf-section {
  margin: 0 0 22px;
}

.mdzip-root .mdzip-manifest-form .mmf-section-title,
.mdzip-root .mdzip-manifest-form .mmf-advanced > summary {
  margin: 0 0 10px;
  padding: 0 0 4px;
  border-bottom: 1px solid var(--mdzip-border-color);
  font-size: 0.8em;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--mdzip-muted-foreground-color);
}

.mdzip-root .mdzip-manifest-form .mmf-advanced > summary {
  cursor: pointer;
  list-style-position: inside;
}

.mdzip-root .mdzip-manifest-form .mmf-field {
  margin: 0 0 14px;
}

.mdzip-root .mdzip-manifest-form label {
  display: block;
  margin: 0 0 4px;
  font-weight: 500;
}

.mdzip-root .mdzip-manifest-form input,
.mdzip-root .mdzip-manifest-form textarea,
.mdzip-root .mdzip-manifest-form select {
  box-sizing: border-box;
  width: 100%;
  padding: 6px 9px;
  border: 1px solid var(--mdzip-widget-border-color, var(--mdzip-border-color));
  border-radius: 5px;
  background: var(--mdzip-widget-background-color, var(--mdzip-editor-background-color));
  color: var(--mdzip-editor-foreground-color);
  font: inherit;
}

.mdzip-root .mdzip-manifest-form textarea {
  resize: vertical;
  min-height: 4.5em;
}

.mdzip-root .mdzip-manifest-form input:focus-visible,
.mdzip-root .mdzip-manifest-form textarea:focus-visible,
.mdzip-root .mdzip-manifest-form select:focus-visible {
  outline: 2px solid var(--mdzip-focus-outline-color, var(--mdzip-link-color));
  outline-offset: 0;
  border-color: transparent;
}

.mdzip-root .mdzip-manifest-form [aria-invalid="true"] {
  border-color: var(--mdzip-error-color, #b03030);
}

.mdzip-root .mdzip-manifest-form :disabled {
  opacity: 0.75;
  cursor: default;
}

.mdzip-root .mdzip-manifest-form .mmf-key {
  padding: 0;
  border: 0;
  background: none;
  font-family: "Cascadia Code", Consolas, monospace;
  font-size: 0.85em;
  font-weight: 400;
  color: var(--mdzip-muted-foreground-color);
}

.mdzip-root .mdzip-manifest-form .mmf-hint {
  margin: 4px 0 0;
  font-size: 0.85em;
  color: var(--mdzip-muted-foreground-color);
}

.mdzip-root .mdzip-manifest-form .mmf-error {
  margin: 4px 0 0;
  font-size: 0.85em;
  color: var(--mdzip-error-color, #b03030);
}

.mdzip-root .mdzip-manifest-form .mmf-error[data-severity="warning"] {
  color: var(--mdzip-warning-color, #8a5a00);
}

.mdzip-root.mdzip-theme-dark .mdzip-manifest-form .mmf-error[data-severity="warning"],
.mdzip-root.mdzip-theme-dark .mdzip-manifest-form .mmf-summary[data-status="warnings"] {
  color: var(--mdzip-warning-color, #e0b050);
}

.mdzip-root.mdzip-theme-dark .mdzip-manifest-form .mmf-error,
.mdzip-root.mdzip-theme-dark .mdzip-manifest-form .mmf-summary[data-status="invalid"] {
  color: var(--mdzip-error-color, #f08080);
}

.mdzip-root .mdzip-manifest-form .mmf-details {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 4px 16px;
  margin: 0 0 10px;
  font-size: 0.9em;
}

.mdzip-root .mdzip-manifest-form .mmf-details dt {
  color: var(--mdzip-muted-foreground-color);
}

.mdzip-root .mdzip-manifest-form .mmf-details dd {
  margin: 0;
  overflow-wrap: anywhere;
}

.mdzip-root .mdzip-manifest-form button {
  padding: 5px 12px;
  border: 1px solid var(--mdzip-widget-border-color, var(--mdzip-border-color));
  border-radius: 5px;
  background: var(--mdzip-control-background-color, transparent);
  color: var(--mdzip-control-foreground-color, inherit);
  font: inherit;
  cursor: pointer;
}

.mdzip-root .mdzip-manifest-form button:hover {
  background: var(--mdzip-control-hover-background-color);
}

.mdzip-root .mdzip-manifest-form button.mmf-link {
  padding: 0;
  border: 0;
  background: none;
  color: var(--mdzip-link-color);
  font-size: 0.9em;
}

.mdzip-root .mdzip-manifest-form button.mmf-link:hover {
  background: none;
  text-decoration: underline;
}

.mdzip-root .plain-text-preview {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
  font-family: "Cascadia Code", Consolas, monospace;
  font-variant-ligatures: none;
  font-feature-settings: "liga" 0, "calt" 0;
  font-size: calc(20px * var(--mdz-zoom));
  line-height: 1.5;
}

.mdzip-root .asset-preview-wrap {
  display: flex;
  justify-content: center;
  align-items: flex-start;
  min-height: 240px;
}

.mdzip-root .asset-preview-video .mdzip-video-frame {
  margin: 0;
  max-width: min(100%, 1200px);
}

.mdzip-root .asset-preview-video video {
  max-height: calc(100vh - 180px);
}

.mdzip-root .asset-preview-image {
  max-width: min(100%, 1200px);
  max-height: calc(100vh - 140px);
  width: auto;
  height: auto;
  border: 1px solid var(--mdzip-border-color);
  background: var(--mdzip-widget-background-color);
}

.mdzip-root .asset-preview-empty {
  padding: 14px 16px;
  border: 1px solid var(--mdzip-border-color);
  border-radius: 6px;
  background: var(--mdzip-widget-background-color);
  color: var(--mdzip-muted-foreground-color);
}

.mdzip-root .md-syntax-heading   { color: #c36f00; }
.mdzip-root .md-syntax-marker,
.mdzip-root .md-syntax-quote     { color: #7a5c00; font-weight: 700; }
.mdzip-root .md-syntax-code,
.mdzip-root .md-syntax-fence     { color: #8a8f00; }
.mdzip-root .md-syntax-link      { color: #0969da; }
.mdzip-root .md-syntax-image     { color: #d100d1; }
.mdzip-root .md-syntax-emphasis  { color: #008b8b; }
.mdzip-root .md-syntax-rule      { color: #6a9955; }

.mdzip-root .mdzip-empty {
  padding: 24px;
  color: var(--mdzip-muted-foreground-color);
}

.mdzip-root .zoom-popover {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px;
  border: 1px solid var(--mdzip-widget-border-color);
  border-radius: 7px;
  background: var(--mdzip-widget-background-color);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.18);
}

.mdzip-root .zoom-level {
  min-width: 44px;
  padding: 0 6px;
  font-size: 12px;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  color: var(--mdzip-editor-foreground-color);
}

.mdzip-root .zoom-stepper {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding-left: 8px;
  border-left: 1px solid var(--mdzip-widget-border-color);
}

.mdzip-root .zoom-popover button {
  height: 24px;
  min-width: 24px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--mdzip-control-foreground-color);
  cursor: pointer;
}

.mdzip-root .zoom-popover button:hover {
  background: var(--mdzip-control-hover-background-color);
}

.mdzip-root .zoom-reset {
  padding: 0 12px;
  border-radius: 999px !important;
  background: var(--mdzip-control-hover-background-color) !important;
  font-size: 12px;
}

.mdzip-root .title-dialog-backdrop {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.32);
  z-index: 100;
}

.mdzip-root .title-dialog {
  width: min(420px, calc(100vw - 32px));
  background: var(--mdzip-editor-background-color);
  border: 1px solid var(--mdzip-widget-border-color);
  border-radius: 6px;
  padding: 14px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.22);
}

.mdzip-root .title-dialog h3 {
  margin: 0;
  font-size: 14px;
}

.mdzip-root .title-dialog p {
  margin: 8px 0 10px;
  font-size: 12px;
  color: var(--mdzip-muted-foreground-color);
}

.mdzip-root .title-dialog input {
  width: 100%;
  border: 1px solid var(--mdzip-widget-border-color);
  background: var(--mdzip-editor-background-color);
  color: var(--mdzip-editor-foreground-color);
  border-radius: 4px;
  padding: 6px 8px;
  font-size: 13px;
}

.mdzip-root .title-dialog select {
  width: 100%;
  border: 1px solid var(--mdzip-widget-border-color);
  background: var(--mdzip-editor-background-color);
  color: var(--mdzip-editor-foreground-color);
  border-radius: 4px;
  padding: 6px 8px;
  font-size: 13px;
}

.mdzip-root .title-dialog input:disabled,
.mdzip-root .title-dialog select:disabled {
  border-color: var(--mdzip-border-color);
  background: var(--mdzip-secondary-background-color);
  color: var(--mdzip-muted-foreground-color);
  opacity: 0.72;
  cursor: not-allowed;
}

.mdzip-root .title-dialog input:disabled::placeholder {
  color: var(--mdzip-muted-foreground-color);
}

.mdzip-root .title-dialog-validation {
  color: #cf222e !important;
}

.mdzip-root .title-dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 12px;
}

.mdzip-root .title-dialog-actions button {
  padding: 5px 10px;
  font-size: 12px;
  cursor: pointer;
  border-radius: 3px;
  border: 1px solid var(--mdzip-border-color);
  background: var(--mdzip-editor-background-color);
  color: var(--mdzip-editor-foreground-color);
}

.mdzip-root .title-dialog-actions .reset-title {
  margin-right: auto;
}

.mdzip-root .title-dialog-actions .save-title {
  border-color: var(--mdzip-accent-color);
  background: var(--mdzip-accent-color);
  color: var(--mdzip-accent-foreground-color);
}

.mdzip-root .image-insert-dialog {
  width: min(460px, calc(100vw - 32px));
}

.mdzip-root .image-insert-options {
  display: grid;
  gap: 6px;
  margin: 10px 0;
  padding: 10px;
  border: 1px solid var(--mdzip-widget-border-color);
  border-radius: 4px;
}

.mdzip-root .image-insert-options legend {
  padding: 0 4px;
  color: var(--mdzip-muted-foreground-color);
  font-size: 12px;
  font-weight: 600;
}

.mdzip-root .image-insert-options label,
.mdzip-root .image-insert-field {
  display: grid;
  gap: 4px;
  font-size: 12px;
}

.mdzip-root .image-insert-options label {
  grid-template-columns: auto 1fr;
  align-items: center;
}

.mdzip-root .image-insert-options input {
  width: auto;
}

.mdzip-root .image-insert-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-top: 8px;
}

.mdzip-root .image-insert-field {
  margin-top: 8px;
}

.mdzip-root .image-insert-field.field-disabled {
  color: var(--mdzip-muted-foreground-color);
}

.mdzip-root .pack-files-dialog {
  width: min(460px, calc(100vw - 32px));
}

.mdzip-root .pack-files-options {
  display: grid;
  gap: 6px;
  margin: 10px 0;
  padding: 10px;
  border: 1px solid var(--mdzip-widget-border-color);
  border-radius: 4px;
}

.mdzip-root .pack-files-options legend {
  padding: 0 4px;
  color: var(--mdzip-muted-foreground-color);
  font-size: 12px;
  font-weight: 600;
}

.mdzip-root .pack-files-options label,
.mdzip-root .pack-files-field {
  display: grid;
  gap: 4px;
  font-size: 12px;
}

.mdzip-root .pack-files-options label {
  grid-template-columns: auto 1fr;
  align-items: center;
}

.mdzip-root .pack-files-options input {
  width: auto;
}

.mdzip-root .pack-files-field {
  margin-top: 8px;
}

.mdzip-root .copy-render-progress-track {
  height: 6px;
  border-radius: 3px;
  background: var(--mdzip-secondary-background-color);
  overflow: hidden;
}

.mdzip-root .copy-render-progress-bar {
  height: 100%;
  background: var(--mdzip-accent-color);
  transition: width 0.1s linear;
}

.mdzip-root .metadata-dialog dl {
  margin: 12px 0 0;
}

.mdzip-root .metadata-dialog {
  width: min(760px, calc(100vw - 32px));
}

.mdzip-root .metadata-dialog h4 {
  margin: 18px 0 0;
  font-size: 13px;
}

.mdzip-root .metadata-dialog h4 + dl {
  margin-top: 6px;
}

.mdzip-root .metadata-row {
  display: grid;
  grid-template-columns: 110px minmax(0, 1fr);
  gap: 12px;
  padding: 7px 0;
  border-bottom: 1px solid var(--mdzip-border-color);
  font-size: 14px;
}

.mdzip-root .metadata-row:last-child {
  border-bottom: 0;
}

.mdzip-root .metadata-row dt {
  color: var(--mdzip-muted-foreground-color);
  font-weight: 600;
}

.mdzip-root .metadata-row dd {
  min-width: 0;
  margin: 0;
  overflow-wrap: anywhere;
}

.mdzip-root .library-row dt a {
  color: var(--mdzip-link-color);
  text-decoration: none;
}

.mdzip-root .library-row dt a:hover,
.mdzip-root .library-row dt a:focus-visible {
  text-decoration: underline;
}

.mdzip-root .library-row {
  grid-template-columns: minmax(230px, 0.75fr) minmax(280px, 1.25fr);
}

.mdzip-root .library-row dt {
  display: flex;
  gap: 8px;
  align-items: baseline;
  white-space: nowrap;
}

.mdzip-root .library-version {
  color: var(--mdzip-muted-foreground-color);
  font-weight: 400;
}

.mdzip-root .library-row dd {
  white-space: nowrap;
}

.mdzip-root .library-description {
  color: var(--mdzip-muted-foreground-color);
}

@media (max-width: 640px) {
  .mdzip-root .library-row {
    grid-template-columns: 1fr;
    gap: 3px;
  }

  .mdzip-root .library-row dd {
    white-space: normal;
  }
}

@media (max-width: 900px) {
  .mdzip-root { --nav-pane-width: 220px; }
}

/* Stack the formatting toolbar only once the pushed-right view-mode toggle no
   longer has enough room between the edit tools and the right-side controls. */
@media (max-width: 760px) {
  .mdzip-root .toolbar {
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    row-gap: 4px;
  }
  .mdzip-root .toolbar-start {
    display: contents;
  }
  .mdzip-root .toolbar-left {
    grid-column: 1;
    grid-row: 1;
  }
  .mdzip-root .edit-toolbar {
    grid-column: 1 / -1;
    grid-row: 2;
    justify-self: start;
    position: static;
    transform: none;
  }
  .mdzip-root .view-mode-toggle-group {
    position: static;
    transform: none;
  }
  .mdzip-root .toolbar-controls {
    grid-column: 3;
    grid-row: 1;
  }
}

@media (max-width: 1100px) {
  .mdzip-root.navigation-pane-visible .toolbar {
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    row-gap: 4px;
  }
  .mdzip-root.navigation-pane-visible .toolbar-start {
    display: contents;
  }
  .mdzip-root.navigation-pane-visible .toolbar-left {
    grid-column: 1;
    grid-row: 1;
  }
  .mdzip-root.navigation-pane-visible .edit-toolbar {
    grid-column: 1 / -1;
    grid-row: 2;
    justify-self: start;
    position: static;
    transform: none;
  }
  .mdzip-root.navigation-pane-visible .view-mode-toggle-group {
    position: static;
    transform: none;
  }
  .mdzip-root.navigation-pane-visible .toolbar-controls {
    grid-column: 3;
    grid-row: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .mdzip-root .nav-pane,
  .mdzip-root .nav-resizer {
    transition: none;
  }
}

@media (max-width: 640px) {
  .mdzip-root .toolbar {
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    row-gap: 6px;
  }
  .mdzip-root .edit-toolbar {
    overflow-x: auto;
  }
  .mdzip-root .toolbar-controls {
    grid-column: 3;
    grid-row: 1;
    justify-self: end;
  }
}

@media print {
  .mdzip-root {
    height: auto;
    min-height: 0;
    overflow: visible;
    display: block;
    background: #ffffff;
    color: #000000;
  }

  .mdzip-root .toolbar,
  .mdzip-root .document-strip,
  .mdzip-root .nav-pane,
  .mdzip-root .nav-resizer,
  .mdzip-root .outline-pane,
  .mdzip-root .outline-resizer,
  .mdzip-root .split-resizer,
  .mdzip-root .edit-pane,
  .mdzip-root .edit-toolbar,
  .mdzip-root .mdzip-tooltip,
  .mdzip-root .nav-context-menu,
  .mdzip-root .title-dialog-backdrop,
  .mdzip-root .theme-popover,
  .mdzip-root .toolbar-popover,
  .mdzip-root .zoom-popover {
    display: none !important;
  }

  .mdzip-root .workspace-shell {
    display: block;
  }

  .mdzip-root .pane-stack,
  .mdzip-root .pane-stack.split-mode {
    display: block;
    height: auto;
  }

  .mdzip-root .preview-pane {
    display: block !important;
    overflow: visible;
    height: auto;
  }

  .mdzip-root .preview-content {
    max-width: 100%;
    padding: 0;
    font-size: 11pt;
    line-height: 1.6;
  }

  .mdzip-root .preview-content h1,
  .mdzip-root .preview-content h2,
  .mdzip-root .preview-content h3,
  .mdzip-root .preview-content h4,
  .mdzip-root .preview-content h5,
  .mdzip-root .preview-content h6 {
    page-break-after: avoid;
    color: #000000;
  }

  .mdzip-root .preview-content pre,
  .mdzip-root .preview-content blockquote,
  .mdzip-root .preview-content img,
  .mdzip-root .preview-content table {
    page-break-inside: avoid;
  }

  .mdzip-root .preview-content pre,
  .mdzip-root .preview-content code {
    white-space: pre-wrap;
    word-break: break-word;
    background: #f6f8fa;
    color: #000000;
    border-color: #d0d7de;
  }

  .mdzip-root .preview-content a {
    color: #000000;
    text-decoration: underline;
  }

  .mdzip-root .preview-content img {
    max-width: 100%;
  }
}

/* Syntax highlighting for code blocks in preview (highlight.js) */
.mdzip-root .preview-content pre code {
  display: block;
  overflow-x: auto;
  padding: 12px;
  background: var(--mdzip-editor-background-color);
  border-radius: 4px;
  font-family: "Courier New", Courier, monospace;
  font-variant-ligatures: none;
  font-feature-settings: "liga" 0, "calt" 0;
  font-size: 12px;
  color: var(--mdzip-editor-foreground-color);
}

/* Dark theme (Monokai-inspired) - highlight.js classes */
.mdzip-root .hljs { color: #f8f8f2; }
.mdzip-root .hljs-comment { color: #75715e; }
.mdzip-root .hljs-string { color: #a6e22e; }
.mdzip-root .hljs-number { color: #ae81ff; }
.mdzip-root .hljs-literal { color: #ae81ff; }
.mdzip-root .hljs-attr { color: #a6e22e; }
.mdzip-root .hljs-keyword { color: #f92672; }
.mdzip-root .hljs-title { color: #a6e22e; }
.mdzip-root .hljs-punctuation { color: #f8f8f2; }
.mdzip-root .hljs-operator { color: #f92672; }

/* Light theme - highlight.js classes */
.mdzip-root.mdzip-theme-light .hljs { color: #383a42; }
.mdzip-root.mdzip-theme-light .hljs-comment { color: #a0a1a7; }
.mdzip-root.mdzip-theme-light .hljs-string { color: #50a14f; }
.mdzip-root.mdzip-theme-light .hljs-number { color: #986801; }
.mdzip-root.mdzip-theme-light .hljs-literal { color: #986801; }
.mdzip-root.mdzip-theme-light .hljs-attr { color: #50a14f; }
.mdzip-root.mdzip-theme-light .hljs-keyword { color: #a626a4; }
.mdzip-root.mdzip-theme-light .hljs-title { color: #50a14f; }
.mdzip-root.mdzip-theme-light .hljs-punctuation { color: #383a42; }
.mdzip-root.mdzip-theme-light .hljs-operator { color: #a626a4; }

/* A text file in the preview (View layout) looks like it does in the editor:
   the editor's font, size and line height, no code-block card, and for JSON
   the editor's colors (#68). These follow the code-block rules above to win. */
.mdzip-root .preview-content pre.plain-text-preview {
  background: none;
  border: none;
  border-radius: 0;
  padding: 0;
  margin: 0;
}

.mdzip-root .preview-content pre.plain-text-preview code {
  display: block;
  padding: 0;
  background: none;
  border-radius: 0;
  font-family: "Cascadia Code", Consolas, monospace;
  font-size: calc(16px * var(--mdz-zoom, 1));
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
  overflow-x: visible;
  color: var(--mdzip-editor-foreground-color);
}

.mdzip-root .plain-text-preview.language-json .hljs-attr { color: #008b8b; }
.mdzip-root .plain-text-preview.language-json .hljs-string { color: #c36f00; }
.mdzip-root .plain-text-preview.language-json .hljs-number { color: #6a9955; }
.mdzip-root .plain-text-preview.language-json .hljs-literal { color: #d100d1; }
.mdzip-root .plain-text-preview.language-json .hljs-punctuation { color: inherit; }
`;
