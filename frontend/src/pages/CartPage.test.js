import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import CartPage, { formatCartPrice } from './CartPage';
import { useCart } from '../context/CartContext';
import { toast } from 'sonner';

jest.mock('../context/CartContext', () => ({ useCart: jest.fn() }));
jest.mock('../context/LanguageContext', () => ({ useLanguage: () => ({ t: key => key.split('.').pop() }) }));
jest.mock('sonner', () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
jest.mock('react-router-dom', () => ({
  Link: ({ to, children, ...props }) => <a href={to} {...props}>{children}</a>,
  useNavigate: () => jest.fn()
}));

const item = {
  id: 'line-1', quantity: 2, unit_price_fcfa: 800, subtotal_fcfa: 1600,
  product: { id: 'product-1', name: 'Chargeur', price_fcfa: 800 }
};

test('formats prices in FCFA', () => {
  expect(formatCartPrice(1600)).toMatch(/^1\s600 FCFA$/);
});

test('updates quantity and confirms clearing, with errors shown on failure', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const updateQuantity = jest.fn().mockResolvedValue(true);
  const clearCart = jest.fn().mockResolvedValue(false);
  useCart.mockReturnValue({
    cart: { items: [item], total_fcfa: 1600 }, loading: false,
    updateQuantity, clearCart, removeFromCart: jest.fn()
  });
  const container = document.createElement('div');
  const root = createRoot(container);
  await act(async () => root.render(<CartPage />));
  await act(async () => container.querySelector('[data-testid="quantity-plus-product-1"]').click());
  expect(updateQuantity).toHaveBeenCalledWith('line-1', 3);
  const button = text => [...container.querySelectorAll('button')].find(b => b.textContent.includes(text));
  await act(async () => button('clearCart').click());
  expect(clearCart).not.toHaveBeenCalled();
  await act(async () => button('Confirmer').click());
  expect(clearCart).toHaveBeenCalled();
  expect(toast.error).toHaveBeenCalled();
  expect(toast.success).not.toHaveBeenCalled();
  await act(async () => root.unmount());
});
