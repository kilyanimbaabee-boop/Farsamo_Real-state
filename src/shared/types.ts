export type Language = 'so' | 'en';

export type PropertyPurpose = 'rent' | 'sale';

export type PropertyStatus = 'active' | 'rented' | 'sold' | 'pending';

export type VerificationStatus = 'demo' | 'verified' | 'pending';

export type PropertyCategory =
  | 'Houses'
  | 'Apartments'
  | 'Villas'
  | 'Luxury Homes'
  | 'Commercial Buildings'
  | 'Offices'
  | 'Shops'
  | 'Land & Plots'
  | 'Hotels'
  | 'Other Properties';

export interface City {
  id: string;
  name: string;
  nameSo: string;
  slug: string;
  region: string;
  lat: number;
  lng: number;
  districts: string[];
  descriptionSo: string;
  descriptionEn: string;
  featured: boolean;
  imageUrl: string;
}

export interface Agent {
  id: string;
  name: string;
  roleSo: string;
  roleEn: string;
  phone: string;
  whatsapp: string;
  email: string;
  city: string;
  bioSo: string;
  bioEn: string;
  experienceYears: number;
  photoUrl: string;
  active: boolean;
}

export interface Property {
  id: string;
  titleSo: string;
  titleEn: string;
  price: number;
  purpose: PropertyPurpose;
  citySlug: string;
  cityName: string;
  district: string;
  category: PropertyCategory;
  bedrooms: number;
  bathrooms: number;
  kitchen: string;
  parking: boolean;
  parkingSpaces: number;
  sizeSqm: number;
  furnished: boolean;
  amenities: string[];
  images: string[];
  descriptionSo: string;
  descriptionEn: string;
  agentId: string;
  contactPhone: string;
  whatsappNumber: string;
  lat: number;
  lng: number;
  publishedAt: string;
  status: PropertyStatus;
  verificationStatus: VerificationStatus;
  isDemo: boolean;
  featured: boolean;
  views: number;
}

export interface Testimonial {
  id: string;
  name: string;
  roleSo: string;
  roleEn: string;
  city: string;
  quoteSo: string;
  quoteEn: string;
  rating: number;
  published: boolean;
}

export interface Inquiry {
  id: string;
  propertyId: string;
  propertyTitle: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  message: string;
  status: 'new' | 'contacted' | 'closed';
  createdAt: string;
}

export interface MediaAsset {
  id: string;
  name: string;
  url: string;
  category: 'property' | 'agent' | 'logo' | 'banner' | 'other';
  sizeBytes: number;
  uploadedBy: string;
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  actor: string;
  action: string;
  target: string;
  timestamp: string;
}

export interface NavItem {
  id: string;
  labelSo: string;
  labelEn: string;
  target: string;
  visible: boolean;
}

export interface SiteSettings {
  siteName: string;
  taglineSo: string;
  taglineEn: string;
  logoUrl: string;
  faviconUrl: string;
  primaryColor: string;
  accentColor: string;
  surfaceColor: string;
  fontDisplay: string;
  fontBody: string;
  defaultLanguage: Language;
  homepageTitleSo: string;
  homepageTitleEn: string;
  siteDescriptionSo: string;
  siteDescriptionEn: string;
  heroTitleSo: string;
  heroTitleEn: string;
  heroSubtitleSo: string;
  heroSubtitleEn: string;
  heroImageUrl: string;
  bannerTextSo: string;
  bannerTextEn: string;
  bannerVisible: boolean;
  whyChooseTitleSo: string;
  whyChooseTitleEn: string;
  contactPhone: string;
  contactPhoneSecondary: string;
  whatsappNumber: string;
  contactEmail: string;
  officeAddressSo: string;
  officeAddressEn: string;
  footerTextSo: string;
  footerTextEn: string;
  socialLinks: {
    facebook: string;
    instagram: string;
    x: string;
    linkedin: string;
    youtube: string;
  };
  navItems: NavItem[];
  featuredPropertyIds: string[];
  popularCitySlugs: string[];
}

export type UserRole = 'super_admin' | 'user';

export type UserPermission =
  | 'properties'
  | 'agents'
  | 'cities'
  | 'inquiries'
  | 'media'
  | 'testimonials'
  | 'reports';

export interface AuthUser {
  username: string;
  displayName: string;
  role: UserRole;
  roleLabel: string;
  permissions: UserPermission[];
  isSuperAdmin: boolean;
  lastLoginAt: string | null;
}

export interface ManagedUser {
  id: string;
  username: string;
  displayName: string;
  email: string;
  role: 'user';
  permissions: UserPermission[];
  active: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  createdBy: string;
}

export interface UploadedFileBlob {
  fileName: string;
  mimeType: string;
  base64: string;
  createdAt: string;
}

export interface AdminProfile {
  username: 'Abdikhabbir' | 'Mohamed';
  displayName: string;
  role: 'Super Administrator';
  hasPasswordSet: boolean;
  lastLoginAt: string | null;
}

export interface AdminOverviewStats {
  totalProperties: number;
  forSale: number;
  forRent: number;
  activeListings: number;
  soldProperties: number;
  rentedProperties: number;
  pendingApproval: number;
  verifiedProperties: number;
  demoProperties: number;
  totalAgents: number;
  activeAgents: number;
  totalCities: number;
  totalDistricts: number;
  totalInquiries: number;
  unreadInquiries: number;
  totalMedia: number;
  totalUsers?: number;
  categoryBreakdown: { category: string; count: number }[];
  topCities: { cityName: string; slug: string; rent: number; sale: number; total: number }[];
  recentActivities: ActivityLog[];
  latestProperties: Property[];
}
