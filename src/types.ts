export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  image_url: string;
  display_order: number;
  product_count?: number;
}

export interface ProductVariant {
  id: number;
  product_id: number;
  label: string;
  sku: string;
  price_inr: number;
  mrp_inr: number;
  stock_qty: number;
  weight_grams: number;
  is_default: number;
}

export interface ProductImage {
  id: number;
  product_id: number;
  image_url: string;
  alt_text: string;
  sort_order: number;
}

export interface Product {
  id: number;
  category_id: number;
  category_name?: string;
  category_slug?: string;
  name: string;
  slug: string;
  subtitle: string;
  description: string;
  benefits: string[];
  ingredients: string;
  dosage: string;
  dosha_suitability: string;
  hsn_code: string;
  gst_rate: number;
  base_price_inr: number;
  mrp_inr: number;
  is_featured: number;
  is_bestseller: number;
  is_new_arrival: number;
  is_active: number;
  meta_title: string;
  meta_description: string;
  variants: ProductVariant[];
  images: ProductImage[];
  review_count: number;
  avg_rating: number;
}

export interface Review {
  id: number;
  product_id: number;
  user_id?: number;
  author_name: string;
  rating: number;
  title: string;
  comment: string;
  is_verified_purchase: number;
  is_approved: number;
  created_at: string;
  product_name?: string;
  product_slug?: string;
}

export interface BlogPost {
  id: number;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  category: string;
  author_name: string;
  read_time_min: number;
  image_url: string;
  meta_title: string;
  meta_description: string;
  is_published: number;
  published_at: string;
}

export interface CartItem {
  productId: number;
  variantId: number;
  name: string;
  slug: string;
  variantLabel: string;
  sku: string;
  priceInr: number;
  mrpInr: number;
  gstRate: number;
  stockQty: number;
  imageUrl: string;
  quantity: number;
}

export interface User {
  id: number;
  name: string;
  email: string;
  phone: string;
  role: 'customer' | 'admin';
}

export interface Address {
  id: number;
  user_id: number;
  full_name: string;
  phone: string;
  line1: string;
  line2: string;
  landmark: string;
  city: string;
  state: string;
  pincode: string;
  address_type: 'Home' | 'Work' | 'Other';
  is_default: number;
}

export interface OrderItem {
  id: number;
  order_id: number;
  product_id: number;
  variant_id: number;
  product_name: string;
  variant_label: string;
  sku: string;
  hsn_code: string;
  quantity: number;
  unit_price_inr: number;
  gst_rate: number;
  gst_amount_inr: number;
  line_total_inr: number;
}

export interface Order {
  id: number;
  order_number: string;
  user_id: number | null;
  guest_email: string;
  shipping_name: string;
  shipping_phone: string;
  shipping_state: string;
  shipping_pincode: string;
  shipping_address?: {
    full_name: string;
    phone: string;
    line1: string;
    line2?: string;
    landmark?: string;
    city: string;
    state: string;
    pincode: string;
  };
  subtotal_inr: number;
  discount_inr: number;
  coupon_code: string;
  gst_total_inr: number;
  cgst_inr: number;
  sgst_inr: number;
  igst_inr: number;
  shipping_inr: number;
  cod_fee_inr: number;
  total_inr: number;
  payment_method: string;
  payment_status: string;
  order_status: string;
  tracking_number: string;
  shipping_provider: string;
  notes: string;
  created_at: string;
  items?: OrderItem[];
  payment?: any;
}

export interface StoreSettings {
  website: {
    brandName?: string;
    tagline?: string;
    supportEmail?: string;
    supportPhone?: string;
    whatsappNumber?: string;
    address?: string;
    gstin?: string;
    originState?: string;
    ayushLicense?: string;
    announcementText?: string;
  };
  shipping: {
    freeShippingThresholdInr?: number;
    standardShippingFeeInr?: number;
    codFeeInr?: number;
    codMaxOrderInr?: number;
    estimatedDeliveryDays?: string;
    defaultProvider?: string;
  };
  payment: {
    razorpayEnabled?: boolean;
    upiEnabled?: boolean;
    cardsEnabled?: boolean;
    netbankingEnabled?: boolean;
    walletsEnabled?: boolean;
    codEnabled?: boolean;
    testModeLabel?: string;
  };
  tax: {
    pricesIncludeGst?: boolean;
    defaultMedicamentGstRate?: number;
    defaultSkincareGstRate?: number;
    companyState?: string;
  };
  razorpayStatus?: {
    keyId: string;
    hasKeySecret: boolean;
    keySecretMasked: string;
    hasWebhookSecret: boolean;
    mode: 'live' | 'test_keys' | 'simulation';
    source: 'environment' | 'admin_dashboard' | 'none';
  };
}

