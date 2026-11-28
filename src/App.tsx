import React, { useEffect } from 'react';
import { StoreProvider, useStore } from './context/StoreContext.tsx';
import {
  Header,
  Footer,
  CartDrawer,
  WhatsAppWidget,
  ToastStack
} from './components/SharedUI.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { ShopPage, CategoriesPage, WishlistPage } from './pages/ShopAndCategories.tsx';
import { ProductDetailPage } from './pages/ProductDetailPage.tsx';
import { CartPage, CheckoutPage } from './pages/CartAndCheckout.tsx';
import {
  LoginPage,
  RegisterPage,
  ForgotPasswordPage,
  CustomerDashboardPage,
  OrderTrackingPage
} from './pages/AuthAndAccount.tsx';
import {
  AboutPage,
  ContactPage,
  BlogPage,
  BlogDetailPage,
  FaqPage,
  LegalPage
} from './pages/EditorialAndLegal.tsx';
import { AdminDashboardPage } from './pages/AdminDashboard.tsx';

function AppRouter() {
  const { route } = useStore();
  const [pathname, searchStr] = route.split('?');
  const cleanPath = pathname === '/' ? '/' : pathname.replace(/\/+$/, '');
  const searchParams = new URLSearchParams(searchStr || '');

  const isAdminRoute = cleanPath === '/admin' || cleanPath.startsWith('/admin/');

  useEffect(() => {
    const titles: Record<string, string> = {
      '/': 'Dakshayurveda – Authentic Ayurvedic & Herbal Wellness',
      '/shop': 'Shop Ayurvedic Formulations | Dakshayurveda',
      '/categories': 'Ayurvedic Categories | Dakshayurveda',
      '/about': 'About Dakshayurveda | Haridwar Classical Apothecary',
      '/contact': 'Contact Care Desk | Dakshayurveda',
      '/blog': 'Ayurvedic Journal | Dakshayurveda',
      '/faq': 'Frequently Asked Questions | Dakshayurveda',
      '/cart': 'Shopping Cart | Dakshayurveda',
      '/checkout': 'Secure Checkout | Dakshayurveda',
      '/login': 'Sign In | Dakshayurveda',
      '/register': 'Create Account | Dakshayurveda',
      '/account': 'My Account | Dakshayurveda',
      '/wishlist': 'Wishlist | Dakshayurveda',
      '/track-order': 'Track Order | Dakshayurveda',
      '/admin': 'Store Administration | Dakshayurveda'
    };
    if (titles[cleanPath]) {
      document.title = titles[cleanPath];
    }
  }, [cleanPath]);

  const renderPage = () => {
    if (cleanPath === '/') return <HomePage />;
    if (cleanPath === '/shop') return <ShopPage />;
    if (cleanPath === '/search') {
      return <ShopPage initialQuery={searchParams.get('q') || ''} />;
    }
    if (cleanPath === '/categories') return <CategoriesPage />;
    if (cleanPath.startsWith('/categories/')) {
      const catSlug = cleanPath.replace('/categories/', '');
      return <ShopPage initialCategory={catSlug} />;
    }
    if (cleanPath.startsWith('/product/')) {
      const slug = cleanPath.replace('/product/', '');
      return <ProductDetailPage slug={slug} />;
    }
    if (cleanPath === '/about') return <AboutPage />;
    if (cleanPath === '/contact') return <ContactPage />;
    if (cleanPath === '/blog') return <BlogPage />;
    if (cleanPath.startsWith('/blog/')) {
      const slug = cleanPath.replace('/blog/', '');
      return <BlogDetailPage slug={slug} />;
    }
    if (cleanPath === '/faq') return <FaqPage />;
    if (cleanPath === '/cart') return <CartPage />;
    if (cleanPath === '/checkout') return <CheckoutPage />;
    if (cleanPath === '/login') return <LoginPage />;
    if (cleanPath === '/register') return <RegisterPage />;
    if (cleanPath === '/forgot-password') return <ForgotPasswordPage />;
    if (cleanPath === '/account') return <CustomerDashboardPage />;
    if (cleanPath === '/wishlist') return <WishlistPage />;
    if (cleanPath === '/track-order') return <OrderTrackingPage />;
    if (cleanPath === '/privacy-policy') return <LegalPage type="privacy" />;
    if (cleanPath === '/terms') return <LegalPage type="terms" />;
    if (cleanPath === '/refund-policy') return <LegalPage type="refund" />;
    if (cleanPath === '/shipping-policy') return <LegalPage type="shipping" />;
    if (isAdminRoute) return <AdminDashboardPage />;

    return <HomePage />;
  };

  if (isAdminRoute) {
    return (
      <>
        <AdminDashboardPage />
        <ToastStack />
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F4] text-[#17221B]">
      <Header />
      <main className="flex-1">{renderPage()}</main>
      <Footer />
      <CartDrawer />
      <WhatsAppWidget />
      <ToastStack />
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <AppRouter />
    </StoreProvider>
  );
}
