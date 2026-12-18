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
import { PageLoader } from '@/components/ui/States';

const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/';

const page = (load) => async () => ({ Component: (await load()).default });

export const router = createBrowserRouter(
  [
    {
      path: '/admin',
      Component: RequireAdmin,
      HydrateFallback: PageLoader,
      children: [
        {
          Component: AdminLayout,
          children: [
            { index: true, lazy: page(() => import('@/pages/admin/DashboardPage')) },
            { path: 'categories', lazy: page(() => import('@/pages/admin/CategoriesPage')) },
            { path: 'products', lazy: page(() => import('@/pages/admin/ProductsPage')) },
            { path: 'products/new', lazy: page(() => import('@/pages/admin/ProductFormPage')) },
            { path: 'products/:id/edit', lazy: page(() => import('@/pages/admin/ProductFormPage')) },
            { path: 'inventory', lazy: page(() => import('@/pages/admin/InventoryPage')) },
            { path: 'orders', lazy: page(() => import('@/pages/admin/OrdersPage')) },
            { path: 'orders/:id', lazy: page(() => import('@/pages/admin/OrderDetailPage')) },
            { path: 'users', lazy: page(() => import('@/pages/admin/UsersPage')) },
            { path: 'reviews', lazy: page(() => import('@/pages/admin/ReviewsPage')) },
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
