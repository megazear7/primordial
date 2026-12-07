import type { LayoutMode } from '../layout';
import type { Camera, ScreenSize } from './camera';
import type { Selectable } from './selection';
import { colonyTable, gathererTable, type StatTable } from './stats-format';
import type { SimState } from '../sim/types';

export interface StatPopUp {
  select(entity: Selectable): void;
  close(): void;
  isOpen(): boolean;
  sync(state: SimState, camera: Camera, screen: ScreenSize, layout: LayoutMode): void;
  element: HTMLElement;
}

export function mountStatPopUp(parent: HTMLElement): StatPopUp {
  const element = document.createElement('section');
  element.className = 'stat-popup panel';
  element.hidden = true;
  parent.appendChild(element);

  let selected: Selectable | null = null;
  let signature = '';

  const close = () => {
    selected = null;
    signature = '';
    element.hidden = true;
    element.textContent = '';
  };

  const select = (entity: Selectable) => {
    selected = entity;
    signature = '';
    element.hidden = false;
  };

  const isAlive = (state: SimState): boolean => {
    if (!selected) return false;
    return 'colonyId' in selected
      ? state.gatherers.some((item) => item.id === selected!.id && item.alive)
      : state.colonies.some((item) => item.id === selected!.id && item.alive);
  };

  const sync = (state: SimState, camera: Camera, screen: ScreenSize, _layout: LayoutMode) => {
    if (!selected) return;
    if (!isAlive(state)) {
      close();
      return;
    }
    const table: StatTable =
      'colonyId' in selected ? gathererTable(state, selected) : colonyTable(state, selected);
    const nextSignature = JSON.stringify(table);
    if (nextSignature !== signature) {
      signature = nextSignature;
      renderTable(element, table);
    }
    position(element, selected, camera, screen);
  };

  return {
    select,
    close,
    isOpen: () => selected !== null,
    sync,
    element,
  };
}

/** Anchors the panel beside the entity, clamped fully inside the viewport. */
export function position(
  element: HTMLElement,
  entity: { x: number; y: number },
  camera: Camera,
  screen: ScreenSize,
  margin = 8,
): void {
  const anchorX = (entity.x - camera.x) * camera.zoom + screen.w / 2;
  const anchorY = (entity.y - camera.y) * camera.zoom + screen.h / 2;
  element.style.left = '0px';
  element.style.top = '0px';
  const box = element.getBoundingClientRect();
  let left = anchorX + 16;
  if (left + box.width > screen.w - margin) left = anchorX - 16 - box.width;
  left = Math.max(margin, Math.min(left, Math.max(margin, screen.w - box.width - margin)));
  let top = anchorY - box.height / 2;
  if (top + box.height > screen.h - margin) top = anchorY - box.height;
  top = Math.max(margin, Math.min(top, Math.max(margin, screen.h - box.height - margin)));
  element.style.left = `${Math.round(left)}px`;
  element.style.top = `${Math.round(top)}px`;
}

function renderTable(root: HTMLElement, table: StatTable): void {
  root.textContent = '';
  const title = document.createElement('h2');
  title.textContent = table.title;
  root.appendChild(title);
  const tableEl = document.createElement('table');
  tableEl.className = 'stat-popup-table';
  const head = document.createElement('tr');
  for (const column of table.columns) {
    const th = document.createElement('th');
    th.textContent = column;
    head.appendChild(th);
  }
  tableEl.appendChild(head);
  for (const row of table.rows) {
    const tr = document.createElement('tr');
    for (const cell of row) {
      const td = document.createElement('td');
      if (cell.swatch !== undefined) {
        const label = document.createElement('span');
        label.textContent = cell.label;
        const swatch = document.createElement('span');
        swatch.className = 'stat-swatch';
        swatch.style.background = `rgb(${(cell.swatch >> 16) & 255},${(cell.swatch >> 8) & 255},${cell.swatch & 255})`;
        td.appendChild(label);
        td.appendChild(swatch);
      } else {
        td.textContent = `${cell.label}: ${cell.value}${cell.unit ? ` (${cell.unit})` : ''}`;
      }
      tr.appendChild(td);
    }
    tableEl.appendChild(tr);
  }
  root.appendChild(tableEl);
}