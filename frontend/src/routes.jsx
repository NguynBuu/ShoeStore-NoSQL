import { createBrowserRouter, Navigate } from 'react-router';
import CustomerLayout from '@/layouts/CustomerLayout';
import AccountLayout from '@/layouts/AccountLayout';
import AdminLayout from '@/layouts/AdminLayout';
import { RequireAdmin, RequireCustomer } from '@/layouts/Guards';
import HomePage from '@/pages/customer/HomePage';
import ProductsPage from '@/pages/customer/ProductsPage';
import ProductDetailPage from '@/pages/customer/ProductDetailPage';
import CategoriesPage from '@/pages/customer/CategoriesPage';
import CategoryPage from '@/pages/customer/CategoryPage';
import LoginPage from '@/pages/customer/LoginPage';
import RegisterPage from '@/pages/customer/RegisterPage';
import ProfilePage from '@/pages/customer/ProfilePage';
import CartPage from '@/pages/customer/CartPage';
import CheckoutPage from '@/pages/customer/CheckoutPage';
import OrderSuccessPage from '@/pages/customer/OrderSuccessPage';
import OrderHistoryPage from '@/pages/customer/OrderHistoryPage';
import OrderDetailPage from '@/pages/customer/OrderDetailPage';
import NotFoundPage from '@/pages/NotFoundPage';
import PendingFeature from '@/pages/PendingFeature';

const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/';

const pending = (title, props = {}) => <PendingFeature title={title} {...props} />;

export const router = createBrowserRouter(
  [
    {
      path: '/admin',
      Component: RequireAdmin,
      children: [
        {
          Component: AdminLayout,
          children: [
            { index: true, element: pending('Tổng quan quản trị', { admin: true }) },
            { path: 'categories', element: pending('Quản lý danh mục', { admin: true }) },
            { path: 'products', element: pending('Quản lý sản phẩm', { admin: true }) },
            { path: 'products/new', element: pending('Thông tin sản phẩm', { admin: true }) },
            { path: 'products/:id/edit', element: pending('Thông tin sản phẩm', { admin: true }) },
            { path: 'inventory', element: pending('Quản lý tồn kho', { admin: true }) },
            { path: 'orders', element: pending('Quản lý đơn hàng', { admin: true }) },
            { path: 'orders/:id', element: pending('Chi tiết đơn hàng', { admin: true }) },
            { path: 'users', element: pending('Quản lý khách hàng', { admin: true }) },
            { path: 'reviews', element: pending('Quản lý đánh giá', { admin: true }) },
            { path: '*', element: <Navigate to="/admin" replace /> },
          ],
        },
      ],
    },
    {
      path: '/',
      Component: CustomerLayout,
      children: [
        { index: true, Component: HomePage },
        { path: 'products', Component: ProductsPage },
        { path: 'products/:id', Component: ProductDetailPage },
        { path: 'categories', Component: CategoriesPage },
        { path: 'categories/:id', Component: CategoryPage },
        { path: 'login', Component: LoginPage },
        { path: 'register', Component: RegisterPage },
        {
          Component: RequireCustomer,
          children: [
            { path: 'cart', Component: CartPage },
            { path: 'checkout', Component: CheckoutPage },
            { path: 'orders/success/:id', Component: OrderSuccessPage },
            {
              path: 'account',
              Component: AccountLayout,
              children: [
                { index: true, element: <Navigate to="profile" replace /> },
                { path: 'profile', Component: ProfilePage },
                { path: 'orders', Component: OrderHistoryPage },
                { path: 'orders/:id', Component: OrderDetailPage },
              ],
            },
          ],
        },
        { path: '*', Component: NotFoundPage },
      ],
    },
  ],
  { basename },
);
