-- End-to-end encrypted chat attachments are uploaded as opaque AES-GCM ciphertext (.e2ee, application/octet-stream).
update storage.buckets
set allowed_mime_types = array_append(allowed_mime_types, 'application/octet-stream')
where id = 'chat-media'
  and allowed_mime_types is not null
  and not ('application/octet-stream' = any(allowed_mime_types));
