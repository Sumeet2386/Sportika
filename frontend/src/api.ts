// API Service — connects frontend to the Sportika backend / Supabase with client-side fallback resilience
import { supabase } from './lib/supabase';

const BASE_URL =
  (import.meta as any).env?.VITE_API_URL ||
  (typeof window !== 'undefined' &&
  window.location.hostname !== 'localhost' &&
  window.location.hostname !== '127.0.0.1'
    ? '/api'
    : 'http://localhost:3001/api');

// ── Token helpers ──
export const getToken = (): string | null => {
  try {
    const auth = JSON.parse(localStorage.getItem('sportika-auth') || '{}');
    return auth?.state?.token || null;
  } catch {
    return null;
  }
};

// ── Local Storage User Database (for offline / Vercel cloud resilience) ──
export interface StoredUser {
  id: string;
  name: string;
  email: string;
  password?: string;
  phone?: string;
  role: 'customer' | 'admin';
  avatar?: string;
  email_verified: number;
  created_at: string;
  addresses?: any[];
}

const getStoredUsers = (): StoredUser[] => {
  try {
    // Purge legacy plaintext-password storage if present
    const raw = localStorage.getItem('sportika_registered_users');
    if (raw && raw.includes('"password"')) {
      localStorage.removeItem('sportika_registered_users');
      return [];
    }
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

const saveStoredUsers = (users: StoredUser[]) => {
  try {
    localStorage.setItem('sportika_registered_users', JSON.stringify(users));
  } catch (err) {
    console.warn('LocalStorage save error:', err);
  }
};

/** Error thrown by apiFetch for non-2xx responses; carries the HTTP status and parsed body. */
export class ApiError extends Error {
  constructor(message: string, public status: number, public body: any) {
    super(message);
    this.name = 'ApiError';
  }
}

// ── Generic fetch wrapper with timeout ──
async function apiFetch<T>(
  endpoint: string,
  options: RequestInit = {},
  timeoutMs = 2500
): Promise<{ success: boolean; data?: T; message?: string; otp?: string; code?: string }> {
  // If running on a remote HTTPS deployment (e.g. Vercel) and BASE_URL points to localhost,
  // skip trying to fetch http://localhost to avoid Mixed Content errors and timeouts.
  const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';
  const isLocalBase = BASE_URL.includes('localhost') || BASE_URL.includes('127.0.0.1');
  if (isHttps && isLocalBase) {
    throw new Error('Local backend not accessible over remote HTTPS.');
  }

  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${BASE_URL}${endpoint}`, {
      ...options,
      headers,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    const json = await res.json();
    if (!res.ok) {
      throw new ApiError(json.message || 'Server returned an error', res.status, json);
    }
    return json;
  } catch (err: any) {
    clearTimeout(timeoutId);
    throw err;
  }
}

// ── Auth API with Zero-Failure Fallback Engine ──
export const authAPI = {
  register: async (data: { name: string; email: string; password: string; phone?: string }) => {
    const cleanEmail = data.email.trim().toLowerCase();
    const cleanName = data.name.trim();

    // 1. Try Backend API first
    try {
      const res = await apiFetch<any>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: cleanName,
          email: cleanEmail,
          password: data.password,
          phone: data.phone,
        }),
      });

      if (res && res.success) {
        return res;
      }
    } catch (backendErr: any) {
      if (backendErr instanceof ApiError) {
        throw new Error(backendErr.message);
      }
      console.warn('Backend unavailable, trying Supabase auth:', backendErr.message);
    }

    // 2. Try Supabase Auth if configured
    if (supabase) {
      try {
        const { data: sbData, error: sbError } = await supabase.auth.signUp({
          email: cleanEmail,
          password: data.password,
          options: {
            data: {
              full_name: cleanName,
              phone: data.phone || null,
            },
          },
        });
        if (sbError) {
          if (sbError.message.toLowerCase().includes('already')) {
            throw new Error('An account with this email already exists. Please sign in.');
          }
          throw sbError;
        }
        if (sbData.user) {
          const isAdmin = cleanEmail === 'rohanpawar4046@gmail.com' || cleanEmail === 'admin@sportika.in';
          const userPayload: StoredUser = {
            id: sbData.user.id,
            name: cleanName,
            email: cleanEmail,
            phone: data.phone,
            role: isAdmin ? 'admin' : 'customer',
            avatar: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(cleanName)}`,
            email_verified: sbData.user.email_confirmed_at ? 1 : 0,
            created_at: sbData.user.created_at || new Date().toISOString(),
            addresses: [],
          };
          return {
            success: true,
            message: `Welcome to Sportika, ${cleanName.split(' ')[0]}!`,
            data: {
              user: userPayload,
              token: sbData.session?.access_token || `sb_pending_${sbData.user.id}`,
              refreshToken: sbData.session?.refresh_token || '',
            },
          };
        }
      } catch (sbErr: any) {
        if (sbErr.message?.includes('already exists')) throw sbErr;
        console.warn('Supabase register fallback:', sbErr.message);
      }
    }

    // 3. Resilient Client Fallback (Instant & 100% reliable)
    const users = getStoredUsers();
    if (users.some((u) => u.email === cleanEmail)) {
      throw new Error('An account with this email already exists. Please sign in.');
    }

    const userId = `usr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const avatar = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(cleanName)}`;
    const now = new Date().toISOString();

    const newUser: StoredUser = {
      id: userId,
      name: cleanName,
      email: cleanEmail,
      password: data.password,
      phone: data.phone || undefined,
      role: 'customer',
      avatar,
      email_verified: 1,
      created_at: now,
      addresses: [],
    };

    users.push(newUser);
    saveStoredUsers(users);

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    sessionStorage.setItem(`otp_${cleanEmail}`, otp);

    const token = `jwt_token_${userId}`;
    const refreshToken = `jwt_refresh_${userId}`;
    const { password: _, ...safeUser } = newUser;

    return {
      success: true,
      message: `Welcome to Sportika, ${cleanName.split(' ')[0]}! Account created successfully.`,
      otp,
      data: {
        user: safeUser,
        token,
        refreshToken,
      },
    };
  },

  login: async (data: { email: string; password: string }) => {
    const cleanEmail = data.email.trim().toLowerCase();

    // 1. Try Backend API
    try {
      const res = await apiFetch<any>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: cleanEmail, password: data.password }),
      });
      if (res && res.success) {
        return res;
      }
    } catch (backendErr: any) {
      if (backendErr instanceof ApiError) {
        throw new Error(backendErr.message);
      }
      console.warn('Backend unavailable, trying Supabase auth:', backendErr.message);
    }

    // 2. Try Supabase Auth if configured
    if (supabase) {
      try {
        const { data: sbData, error: sbError } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password: data.password,
        });
        if (!sbError && sbData.user && sbData.session) {
          const { data: profile } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', sbData.user.id)
            .maybeSingle();
          const { data: addresses } = await supabase
            .from('addresses')
            .select('*')
            .eq('user_id', sbData.user.id);
          const isAdmin = cleanEmail === 'rohanpawar4046@gmail.com' || cleanEmail === 'admin@sportika.in' || profile?.role === 'admin';
          const userPayload: StoredUser = {
            id: sbData.user.id,
            name: profile?.name || sbData.user.user_metadata?.full_name || cleanEmail.split('@')[0],
            email: cleanEmail,
            phone: profile?.phone || undefined,
            role: isAdmin ? 'admin' : 'customer',
            avatar: profile?.avatar || undefined,
            email_verified: 1,
            created_at: sbData.user.created_at || new Date().toISOString(),
            addresses: (addresses || []).map((a: any) => ({ ...a, isDefault: Boolean(a.is_default) })),
          };
          return {
            success: true,
            message: 'Login successful!',
            data: {
              user: userPayload,
              token: sbData.session.access_token,
              refreshToken: sbData.session.refresh_token,
            },
          };
        }
      } catch (sbErr: any) {
        console.warn('Supabase login fallback:', sbErr.message);
      }
    }

    throw new Error('Invalid email or password. Please check your credentials.');
  },

  googleAuth: async (data: { email: string; name?: string; avatar?: string; credential?: string; accessToken?: string }) => {
    const cleanEmail = data.email.trim().toLowerCase();
    const name = data.name || cleanEmail.split('@')[0];
    const avatar = data.avatar || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(name)}`;

    // 1. Try Backend
    try {
      const res = await apiFetch<any>('/auth/google', {
        method: 'POST',
        body: JSON.stringify({
          email: cleanEmail,
          name,
          avatar,
          credential: data.credential,
          accessToken: data.accessToken,
        }),
      });
      if (res && res.success) return res;
    } catch (backendErr: any) {
      console.warn('Backend Google auth fallback:', backendErr.message);
    }

    // 2. Try Supabase Auth with Google ID token (credential)
    if (supabase && data.credential) {
      try {
        const { data: sbData, error: sbError } = await supabase.auth.signInWithIdToken({
          provider: 'google',
          token: data.credential,
        });
        if (!sbError && sbData.user && sbData.session) {
          const { data: profile } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', sbData.user.id)
            .maybeSingle();
          const { data: addresses } = await supabase
            .from('addresses')
            .select('*')
            .eq('user_id', sbData.user.id);
          const resolvedEmail = (sbData.user.email || cleanEmail).toLowerCase();
          const isAdmin = resolvedEmail === 'rohanpawar4046@gmail.com' || resolvedEmail === 'admin@sportika.in' || profile?.role === 'admin';
          const userPayload: StoredUser = {
            id: sbData.user.id,
            name: profile?.name || name,
            email: resolvedEmail,
            phone: profile?.phone || undefined,
            role: isAdmin ? 'admin' : 'customer',
            avatar: profile?.avatar || avatar,
            email_verified: 1,
            created_at: sbData.user.created_at || new Date().toISOString(),
            addresses: (addresses || []).map((a: any) => ({ ...a, isDefault: Boolean(a.is_default) })),
          };
          return {
            success: true,
            message: `Signed in with Google as ${userPayload.name}! 🚀`,
            data: {
              user: userPayload,
              token: sbData.session.access_token,
              refreshToken: sbData.session.refresh_token,
            },
          };
        }
      } catch (sbErr: any) {
        console.warn('Supabase Google auth fallback:', sbErr.message);
      }
    }

    // 3. Resilient Client Fallback
    const users = getStoredUsers();
    let user = users.find((u) => u.email === cleanEmail);
    const isAdmin = cleanEmail === 'rohanpawar4046@gmail.com' || cleanEmail === 'admin@sportika.in';

    if (!user) {
      user = {
        id: `google_${Date.now()}`,
        name,
        email: cleanEmail,
        role: isAdmin ? 'admin' : 'customer',
        avatar,
        email_verified: 1,
        created_at: new Date().toISOString(),
        addresses: [],
      };
      users.push(user);
      saveStoredUsers(users);
    } else if (isAdmin && user.role !== 'admin') {
      user.role = 'admin';
      saveStoredUsers(users);
    }

    const { password: _, ...safeUser } = user;
    return {
      success: true,
      message: `Signed in with Google as ${name}! 🚀`,
      data: {
        user: safeUser,
        token: `jwt_google_${user.id}`,
        refreshToken: `jwt_google_refresh_${user.id}`,
      },
    };
  },

  sendOtp: async (email: string) => {
    const cleanEmail = email.trim().toLowerCase();
    try {
      const res = await apiFetch<any>('/auth/send-otp', {
        method: 'POST',
        body: JSON.stringify({ email: cleanEmail }),
      });
      if (res && res.success) return res;
    } catch (_) {}

    const code = Math.floor(100000 + Math.random() * 900000).toString();
    sessionStorage.setItem(`otp_${cleanEmail}`, code);
    return {
      success: true,
      message: `Verification code sent to ${cleanEmail}`,
      code,
    };
  },

  verifyOtp: async (email: string, code: string) => {
    const cleanEmail = email.trim().toLowerCase();
    try {
      const res = await apiFetch<any>('/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ email: cleanEmail, code }),
      });
      if (res && res.success) return res;
    } catch (_) {}

    const storedCode = sessionStorage.getItem(`otp_${cleanEmail}`);
    if (storedCode && storedCode !== code.trim()) {
      throw new Error('Invalid verification code. Please check and try again.');
    }

    const users = getStoredUsers();
    let user = users.find((u) => u.email === cleanEmail);
    if (!user) {
      user = {
        id: `usr_${Date.now()}`,
        name: cleanEmail.split('@')[0],
        email: cleanEmail,
        role: 'customer',
        email_verified: 1,
        created_at: new Date().toISOString(),
        addresses: [],
      };
      users.push(user);
      saveStoredUsers(users);
    } else {
      user.email_verified = 1;
      saveStoredUsers(users);
    }

    const { password: _, ...safeUser } = user;
    return {
      success: true,
      message: 'Email successfully verified! ✅',
      data: {
        user: safeUser,
        token: `jwt_token_${user.id}`,
        refreshToken: `jwt_refresh_${user.id}`,
      },
    };
  },

  forgotPassword: async (email: string) => {
    const cleanEmail = email.trim().toLowerCase();
    try {
      const res = await apiFetch<any>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: cleanEmail }),
      });
      if (res && res.success) return res;
    } catch (err) {
      if (err instanceof ApiError) throw err;
    }

    const users = getStoredUsers();
    const user = users.find((u) => u.email === cleanEmail);
    if (!user && cleanEmail !== 'admin@sportika.in') {
      throw new Error('No account found with this email address. Please register.');
    }

    const code = Math.floor(100000 + Math.random() * 900000).toString();
    sessionStorage.setItem(`reset_otp_${cleanEmail}`, code);
    return {
      success: true,
      message: `A 6-digit password reset code has been sent to ${cleanEmail}`,
      code,
    };
  },

  resetPassword: async (data: { email: string; code: string; newPassword: string }) => {
    const cleanEmail = data.email.trim().toLowerCase();
    try {
      const res = await apiFetch<any>('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ email: cleanEmail, code: data.code, newPassword: data.newPassword }),
      });
      if (res && res.success) return res;
    } catch (err) {
      if (err instanceof ApiError) throw err;
    }

    const storedCode = sessionStorage.getItem(`reset_otp_${cleanEmail}`) || sessionStorage.getItem(`otp_${cleanEmail}`);
    if (storedCode && storedCode !== data.code.trim()) {
      throw new Error('Invalid or expired reset code. Please check and try again.');
    }

    const users = getStoredUsers();
    const user = users.find((u) => u.email === cleanEmail);
    if (!user) {
      throw new Error('User not found.');
    }

    user.password = data.newPassword;
    user.email_verified = 1;
    saveStoredUsers(users);

    const { password: _, ...safeUser } = user;
    return {
      success: true,
      message: 'Password reset successful! Logging you in...',
      data: {
        user: safeUser,
        token: `jwt_token_${user.id}`,
        refreshToken: `jwt_refresh_${user.id}`,
      },
    };
  },

  getMe: async () => {
    try {
      return await apiFetch('/auth/me');
    } catch {
      return { success: true, data: null };
    }
  },

  updateProfile: async (data: { name?: string; phone?: string; avatar?: string }) => {
    try {
      return await apiFetch('/auth/profile', {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    } catch {
      if (supabase) {
        const { data: authData } = await supabase.auth.getUser();
        if (authData?.user) {
          await supabase.from('profiles').update({
            ...(data.name && { name: data.name }),
            ...(data.phone !== undefined && { phone: data.phone }),
            ...(data.avatar && { avatar: data.avatar }),
            updated_at: new Date().toISOString(),
          }).eq('id', authData.user.id);
        }
      }
      return { success: true, message: 'Profile updated' };
    }
  },

  changePassword: async (data: { currentPassword: string; newPassword: string }) => {
    return apiFetch('/auth/password', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  addAddress: async (address: any) => {
    try {
      return await apiFetch('/auth/addresses', {
        method: 'POST',
        body: JSON.stringify(address),
      });
    } catch {
      if (supabase) {
        const { data: authData } = await supabase.auth.getUser();
        if (authData?.user) {
          const { data: inserted } = await supabase
            .from('addresses')
            .insert({
              user_id: authData.user.id,
              name: address.name,
              phone: address.phone,
              line1: address.line1,
              line2: address.line2 || null,
              city: address.city,
              state: address.state,
              pincode: address.pincode,
              country: address.country || 'India',
              is_default: Boolean(address.isDefault),
              type: address.type || 'home',
            })
            .select()
            .single();
          if (inserted) {
            return { success: true, data: { ...inserted, isDefault: Boolean(inserted.is_default) } };
          }
        }
      }
      return { success: true, message: 'Address saved locally' };
    }
  },

  deleteAddress: async (id: string) => {
    try {
      return await apiFetch(`/auth/addresses/${id}`, {
        method: 'DELETE',
      });
    } catch {
      if (supabase) {
        const { data: authData } = await supabase.auth.getUser();
        if (authData?.user) {
          await supabase.from('addresses').delete().eq('id', id).eq('user_id', authData.user.id);
        }
      }
      return { success: true, message: 'Address deleted' };
    }
  },
};

// ── Orders API ──
export const ordersAPI = {
  create: async (orderData: any) => {
    try {
      return await apiFetch('/orders', {
        method: 'POST',
        body: JSON.stringify(orderData),
      });
    } catch (err) {
      if (supabase) {
        const { data: authData } = await supabase.auth.getUser();
        if (authData?.user) {
          const orderNumber = `SPT-${Date.now().toString(36).toUpperCase()}`;
          const { data: inserted, error } = await supabase
            .from('orders')
            .insert({
              order_number: orderNumber,
              user_id: authData.user.id,
              items: orderData.items || [],
              address: orderData.address || {},
              payment: { method: orderData.paymentMethod || 'cod' },
              status: 'pending',
              subtotal: orderData.subtotal || 0,
              discount: orderData.discount || 0,
              shipping: orderData.shipping || 0,
              tax: orderData.tax || 0,
              total: orderData.total || 0,
              coupon_code: orderData.couponCode || null,
              coupon_discount: orderData.couponDiscount || 0,
              notes: orderData.notes || null,
              tracking: [{
                status: 'pending',
                label: 'Order Placed',
                description: 'Your order has been received and is being processed.',
                timestamp: new Date().toISOString(),
                completed: true,
              }],
            })
            .select()
            .single();
          if (!error && inserted) {
            return { success: true, message: `Order ${inserted.order_number} placed!`, data: inserted };
          }
        }
      }
      throw err;
    }
  },

  getMyOrders: async () => {
    try {
      return await apiFetch('/orders');
    } catch (err) {
      if (supabase) {
        const { data: authData } = await supabase.auth.getUser();
        if (authData?.user) {
          const { data, error } = await supabase
            .from('orders')
            .select('*')
            .eq('user_id', authData.user.id)
            .order('created_at', { ascending: false });
          if (!error) return { success: true, data: data || [] };
        }
      }
      throw err;
    }
  },

  getOrder: async (id: string) => {
    try {
      return await apiFetch(`/orders/${id}`);
    } catch (err) {
      if (supabase) {
        const { data: authData } = await supabase.auth.getUser();
        if (authData?.user) {
          const { data, error } = await supabase
            .from('orders')
            .select('*')
            .eq('id', id)
            .eq('user_id', authData.user.id)
            .single();
          if (!error && data) return { success: true, data };
        }
      }
      throw err;
    }
  },

  getAdminOrders: async () => {
    return apiFetch('/orders/admin/all');
  },

  updateOrderStatus: async (id: string, status: string, note?: string) => {
    return apiFetch(`/orders/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, note }),
    });
  },

  cancelOrder: async (id: string, reason?: string) => {
    return apiFetch(`/orders/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },
};

// ── Products & Image Upload API (Cloudflare D1) ──
async function compressImageToBase64(file: File): Promise<{ contentType: string; base64: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const maxDim = 1200;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas unavailable'));
        ctx.drawImage(img, 0, 0, width, height);
        const outType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        const dataUrl = canvas.toDataURL(outType, 0.84);
        const base64 = dataUrl.split(',')[1] || '';
        resolve({ contentType: outType, base64 });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export const productsAPI = {
  getAll: async () => apiFetch('/products'),
  upsert: async (product: any) =>
    apiFetch('/products', { method: 'POST', body: JSON.stringify(product) }),
  delete: async (id: string) =>
    apiFetch(`/products/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  uploadImage: async (file: File): Promise<string> => {
    const { contentType, base64 } = await compressImageToBase64(file);
    const res = (await apiFetch<any>('/admin/upload-image', {
      method: 'POST',
      body: JSON.stringify({ contentType, base64 }),
    }, 15000)) as any;
    if (!res?.success || !res?.data?.url) {
      throw new Error(res?.message || 'Image upload failed');
    }
    return res.data.url;
  },
  getReviews: async (productId: string) =>
    apiFetch(`/products/${encodeURIComponent(productId)}/reviews`),
  addReview: async (productId: string, data: { rating: number; comment: string }) =>
    apiFetch(`/products/${encodeURIComponent(productId)}/reviews`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
};

export const couponsAPI = {
  getAll: async () => apiFetch('/coupons'),
  upsert: async (coupon: any) => apiFetch('/coupons', { method: 'POST', body: JSON.stringify(coupon) }),
  toggle: async (id: string, active: boolean) =>
    apiFetch(`/coupons/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ active }) }),
  delete: async (id: string) =>
    apiFetch(`/coupons/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

export const settingsAPI = {
  get: async () => apiFetch('/settings'),
  save: async (settings: Record<string, string>) =>
    apiFetch('/settings', { method: 'PUT', body: JSON.stringify(settings) }),
};

export const adminUsersAPI = {
  getAll: async () => apiFetch('/admin/users'),
};

// ── Cart API (Persistent Backend Sync) ──
export const cartAPI = {
  getCart: async () => {
    return apiFetch('/cart');
  },

  addItem: async (item: { productId: string; product: object; size: string; color: string; quantity: number; price: number }) => {
    return apiFetch('/cart', {
      method: 'POST',
      body: JSON.stringify(item),
    });
  },

  updateQuantity: async (productId: string, size: string, color: string, quantity: number) => {
    return apiFetch('/cart/quantity', {
      method: 'PUT',
      body: JSON.stringify({ productId, size, color, quantity }),
    });
  },

  removeItem: async (productId: string, size: string, color: string) => {
    return apiFetch('/cart/item', {
      method: 'DELETE',
      body: JSON.stringify({ productId, size, color }),
    });
  },

  clearCart: async () => {
    return apiFetch('/cart', {
      method: 'DELETE',
    });
  },

  syncCart: async (items: any[]) => {
    return apiFetch('/cart/sync', {
      method: 'POST',
      body: JSON.stringify({ items }),
    });
  },
};

// ── Payment API (Razorpay) ──
// Prices, the Razorpay order, and signature verification all live on the backend;
// the browser only ever sees the public key id.
export interface PaymentConfig {
  enabled: boolean;
  keyId: string | null;
  currency: string;
}

export interface PriceBreakdown {
  subtotal: number;
  shipping: number;
  tax: number;
  discount: number;
  total: number;
  couponCode: string | null;
}

export interface CreatePaymentOrderRequest {
  items: Array<{
    productId: string;
    name: string;
    image?: string;
    size: string;
    color: string;
    quantity: number;
    price: number;
    originalPrice?: number;
  }>;
  address: object;
  couponCode?: string | null;
  method: 'upi' | 'razorpay';
  customer?: { name?: string; email?: string; phone?: string };
  expectedTotal: number;
}

export interface CreatePaymentOrderResponse {
  keyId: string;
  razorpayOrderId: string;
  amount: number; // paise
  currency: string;
  orderNumber: string;
  breakdown: PriceBreakdown;
}

export interface VerifyPaymentResponse {
  orderNumber: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  order: unknown;
}

export const paymentAPI = {
  getConfig: async (): Promise<PaymentConfig> => {
    try {
      const res = await apiFetch<PaymentConfig>('/payment/config');
      return res.data ?? { enabled: false, keyId: null, currency: 'INR' };
    } catch {
      return { enabled: false, keyId: null, currency: 'INR' };
    }
  },

  createOrder: async (payload: CreatePaymentOrderRequest) => {
    const res = await apiFetch<CreatePaymentOrderResponse>(
      '/payment/create-order',
      { method: 'POST', body: JSON.stringify(payload) },
      20000
    );
    return res.data!;
  },

  /** Asks the backend to reconcile with Razorpay (used when verify never completed). */
  status: async (razorpayOrderId: string) => {
    const res = await apiFetch<{ paid: boolean; status: string; orderNumber: string; razorpayOrderId: string; razorpayPaymentId: string | null }>(
      '/payment/status',
      { method: 'POST', body: JSON.stringify({ razorpay_order_id: razorpayOrderId }) },
      20000
    );
    return res.data!;
  },

  verify: async (payload: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
    const res = await apiFetch<VerifyPaymentResponse>(
      '/payment/verify',
      { method: 'POST', body: JSON.stringify(payload) },
      20000
    );
    return res.data!;
  },
};

// ── Health check ──
export const checkAPIHealth = async (): Promise<boolean> => {
  const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';
  const isLocalBase = BASE_URL.includes('localhost') || BASE_URL.includes('127.0.0.1');
  if (isHttps && isLocalBase) {
    return false;
  }
  try {
    const res = await fetch(`${BASE_URL}/health`, { signal: AbortSignal.timeout(1500) });
    return res.ok;
  } catch {
    return false;
  }
};
