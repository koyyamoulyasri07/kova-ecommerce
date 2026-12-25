export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  name: string;
  phone: string;
  avatarUrl: string;
  role: 'customer' | 'admin' | string;
  emailVerified: boolean;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  sortOrder: number;
}

export interface ProductImage {
  id: number;
  productId: number;
  url: string;
  alt: string;
  sortOrder: number;
  isPrimary: boolean;
}

export interface ProductVariant {
  id: number;
  productId: number;
  label: string;
  size: string;
  color: string;
  colorHex: string;
  sku: string;
  priceDeltaCents: number;
  stock: number;
}

export interface Product {
  id: number;
  sku: string;
  name: string;
  slug: string;
  subtitle: string;
  description: string;
  categoryId: number;
  category: { id: number; name: string; slug: string } | null;
  brand: string;
  priceCents: number;
  compareAtPriceCents: number | null;
  stock: number;
  lowStockThreshold: number;
  ratingAvg: number;
  reviewCount: number;
  isFeatured: boolean;
  isTrending: boolean;
  isBestSeller: boolean;
  isNewArrival: boolean;
  isActive: boolean;
  specsJson: Record<string, string>;
  images: ProductImage[];
  variants: ProductVariant[];
}

export interface Review {
  id: number;
  productId: number;
  authorName: string;
  rating: number;
  title: string;
  body: string;
  isVerifiedPurchase: boolean;
  createdAt: string;
}

export interface ProductQuestion {
  id: number;
  productId: number;
  authorName: string;
  question: string;
  answer: string | null;
  answeredAt: string | null;
  createdAt: string;
}

export interface CartItem {
  id?: number;
  productId: number;
  variantId: number | null;
  quantity: number;
  productName: string;
  slug: string;
  sku: string;
  variantLabel: string;
  unitPriceCents: number;
  stock: number;
  imageUrl: string;
}

export interface Address {
  id: number;
  label: string;
  fullName: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
}

export interface OrderItem {
  id?: number;
  productId?: number | null;
  productName: string;
  variantLabel: string;
  sku: string;
  unitPriceCents: number;
  quantity: number;
  totalCents: number;
  imageUrl: string;
}

export interface ReturnRequest {
  id: number;
  orderId: number;
  orderNumber?: string;
  customerEmail?: string;
  type: 'return' | 'refund' | 'cancel' | string;
  reason: string;
  status: 'requested' | 'approved' | 'rejected' | 'processed' | string;
  refundAmountCents: number;
  adminNote: string;
  createdAt: string;
}

export interface Order {
  id: number;
  orderNumber: string;
  status: string;
  paymentMethod: 'razorpay' | 'stripe' | 'cod' | string;
  paymentStatus: 'pending' | 'paid' | 'failed' | 'refunded' | string;
  currency: string;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  couponCode: string | null;
  shippingMethod: string;
  shippingAddressJson: {
    fullName: string;
    phone: string;
    line1: string;
    line2?: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  billingAddressJson: {
    fullName: string;
    phone: string;
    line1: string;
    line2?: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  trackingNumber: string;
  customerEmail: string;
  customerName: string;
  customerPhone: string;
  createdAt: string;
  items?: OrderItem[];
  returns?: ReturnRequest[];
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  link: string;
  createdAt: string;
}

export interface StoreSettings {
  announcement?: { enabled: boolean; text: string; linkText: string };
  hero?: { kicker: string; title: string; subtitle: string; ctaLabel: string; imageUrl: string };
  contact?: { email: string; phone: string; address: string; hours: string };
  testimonials?: { items: Array<{ name: string; role: string; location: string; quote: string }> };
}
