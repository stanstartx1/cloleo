import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import DraggableSupportButton, { clampPosition } from './DraggableSupportButton';

test('keeps the button inside the available screen', () => {
  expect(clampPosition(-50, 900, { minX: 8, minY: 8, maxX: 300, maxY: 500 }))
    .toEqual({ x: 8, y: 500 });
});

test('dragging moves the button without opening support', () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear();
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const onOpen = jest.fn();
  const rect = jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    left: 100, top: 100, right: 156, bottom: 156, width: 56, height: 56
  });
  act(() => root.render(<DraggableSupportButton onOpen={onOpen} />));
  const button = container.querySelector('button');
  const pointer = (type, x, y) => {
    const event = new MouseEvent(type, { bubbles: true, button: 0, clientX: x, clientY: y });
    Object.defineProperties(event, { pointerId: { value: 1 }, isPrimary: { value: true } });
    button.dispatchEvent(event);
  };
  act(() => {
    pointer('pointerdown', 110, 110);
    pointer('pointermove', 180, 200);
    pointer('pointerup', 180, 200);
  });
  expect(button.style.left).toBe('170px');
  expect(button.style.top).toBe('190px');
  act(() => button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })));
  expect(onOpen).not.toHaveBeenCalled();
  act(() => {
    pointer('pointerdown', 180, 200);
    pointer('pointerup', 180, 200);
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
  });
  expect(onOpen).toHaveBeenCalledTimes(1);
  act(() => root.unmount());
  container.remove();
  rect.mockRestore();
  localStorage.clear();
});
