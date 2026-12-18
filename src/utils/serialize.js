'use strict';

const { shortTime } = require('./time');

const AVATAR_SQL = `(SELECT d.file_path
            FROM provider_documents d
           WHERE d.provider_id = p.id
             AND d.doc_type = 'profile_photo'
             AND (d.mime_type LIKE 'image/%' OR d.file_path ~* '\\.(jpg|jpeg|png|webp|heic)$')
           ORDER BY d.created_at DESC
           LIMIT 1) AS avatar_path`;

function coord(value) {
  if (value === null || value === undefined) return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function user(row) {
  if (!row) return null;
  return {
    id: row.id,
    role: row.role,
    name: row.name,
    phone: row.phone,
    email: row.email,
    created_at: row.created_at,
  };
}

function document(row) {
  return {
    id: row.id,
    doc_type: row.doc_type,
    file_url: row.file_path,
    original_name: row.original_name,
    mime_type: row.mime_type,
    size_bytes: row.size_bytes,
    created_at: row.created_at,
  };
}

function service(row) {
  return {
    id: row.id,
    provider_id: row.provider_id,
    name: row.name,
    description: row.description,
    price: row.price,
    duration_minutes: row.duration_minutes,
    image_url: row.image_path,
    is_active: row.is_active,
    subcategory_id: row.subcategory_id === undefined ? null : row.subcategory_id,
    created_at: row.created_at,
  };
}

function servicePublic(row) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    price: row.price,
    duration_minutes: row.duration_minutes,
    image_url: row.image_path,
    subcategory_id: row.subcategory_id === undefined ? null : row.subcategory_id,
    subcategory: row.subcategory_name || null,
    created_at: row.created_at,
    provider: {
      id: row.provider_id,
      business_name: row.business_name,
      owner_name: row.owner_name || null,
      avatar_url: row.avatar_path || null,
      category: row.category_name || null,
      city: row.city,
      address: row.address,
      latitude: coord(row.latitude),
      longitude: coord(row.longitude),
      rating_avg: row.rating_avg,
      rating_count: row.rating_count,
    },
  };
}

function workingHour(row) {
  return {
    id: row.id,
    weekday: row.weekday,
    start_time: shortTime(row.start_time),
    end_time: shortTime(row.end_time),
  };
}

function providerPublic(row) {
  return {
    id: row.id,
    business_name: row.business_name,
    owner_name: row.owner_name || null,
    service_name: row.service_name || null,
    avatar_url: row.avatar_path || null,
    category: row.category_name || null,
    category_id: row.category_id || null,
    description: row.description,
    city: row.city,
    service_areas: row.service_areas || [],
    latitude: coord(row.latitude),
    longitude: coord(row.longitude),
    rating_avg: row.rating_avg,
    rating_count: row.rating_count,
    price_from: row.price_from === undefined ? null : row.price_from,
    is_favorite: row.is_favorite === undefined ? undefined : row.is_favorite,
    created_at: row.created_at,
  };
}

function providerSelf(row) {
  return {
    id: row.id,
    user_id: row.user_id,
    business_name: row.business_name,
    owner_name: row.owner_name || null,
    avatar_url: row.avatar_path || null,
    category: row.category_name || null,
    category_id: row.category_id || null,
    description: row.description,
    city: row.city,
    address: row.address,
    service_areas: row.service_areas || [],
    latitude: coord(row.latitude),
    longitude: coord(row.longitude),
    status: row.status,
    rejection_reason: row.rejection_reason,
    reviewed_at: row.reviewed_at,
    rating_avg: row.rating_avg,
    rating_count: row.rating_count,
    owner_name: row.owner_name,
    phone: row.phone,
    email: row.email,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function booking(row) {
  return {
    id: row.id,
    status: row.status,
    scheduled_at: row.scheduled_at,
    service: {
      id: row.service_id,
      name: row.service_name,
      price: row.price,
      duration_minutes: row.duration_minutes,
    },
    provider: {
      id: row.provider_id,
      business_name: row.business_name,
    },
    customer: {
      id: row.customer_id,
      name: row.customer_name,
      phone: row.customer_phone,
    },
    notes: row.notes,
    provider_note: row.provider_note,
    responded_at: row.responded_at,
    has_review: row.has_review === undefined ? undefined : row.has_review,
    review_rating: row.review_rating === undefined || row.review_rating === null
      ? null
      : Number(row.review_rating),
    review_comment: row.review_comment || null,
    review_created_at: row.review_created_at || null,
    created_at: row.created_at,
  };
}

function review(row) {
  return {
    id: row.id,
    booking_id: row.booking_id,
    provider_id: row.provider_id,
    rating: row.rating,
    comment: row.comment,
    customer_name: row.customer_name,
    created_at: row.created_at,
  };
}

function notification(row) {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body || '',
    data: row.data || {},
    is_read: row.read_at !== null && row.read_at !== undefined,
    read_at: row.read_at || null,
    created_at: row.created_at,
  };
}

function supportMessage(row) {
  return {
    id: row.id,
    conversation_id: row.conversation_id,
    sender_role: row.sender_role,
    body: row.body,
    is_read: row.read_at !== null && row.read_at !== undefined,
    read_at: row.read_at || null,
    created_at: row.created_at,
  };
}

function supportConversation(row) {
  return {
    id: row.id,
    user_id: row.user_id,
    user_name: row.user_name || null,
    user_phone: row.user_phone || null,
    user_role: row.user_role || null,
    last_message_at: row.last_message_at || null,
    last_message: row.last_message_body === undefined ? undefined : row.last_message_body || null,
    last_sender_role: row.last_sender_role || null,
    unread: row.unread === undefined ? undefined : Number(row.unread),
    created_at: row.created_at,
  };
}

function pagination({ page, limit, total }) {
  return {
    page,
    limit,
    total,
    total_pages: limit > 0 ? Math.ceil(total / limit) : 0,
  };
}

module.exports = {
  AVATAR_SQL,
  user,
  document,
  service,
  servicePublic,
  workingHour,
  providerPublic,
  providerSelf,
  booking,
  review,
  notification,
  supportMessage,
  supportConversation,
  pagination,
};
