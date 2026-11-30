import { supabase } from "../config/supabaseClient.js";
const BUCKET = "documentos";

function presentDocument(row, previewUrl, downloadUrl) {
  return {
    id: row.id,
    name: row.file_name,
    stageId: row.stage_id,
    documentType: row.document_type || "preparacion",
    sizeKb: Math.max(1, Math.round((row.size_bytes || 0) / 1024)),
    uploadedAt: new Date(row.created_at).toLocaleDateString("es-PE", { day: "numeric", month: "short", year: "numeric" }),
    url: previewUrl,
    downloadUrl,
    storagePath: row.storage_path
  };
}

export async function listDocuments(userId) {
  const { data, error } = await supabase.from("documentos_usuario")
    .select("id,stage_id,file_name,storage_path,mime_type,size_bytes,document_type,created_at")
    .eq("user_id", userId).order("created_at", { ascending: false });
  if (error) throw error;
  return Promise.all((data || []).map(async row => {
    const [{ data: preview, error: previewError }, { data: download, error: downloadError }] = await Promise.all([
      supabase.storage.from(BUCKET).createSignedUrl(row.storage_path, 604800),
      supabase.storage.from(BUCKET).createSignedUrl(row.storage_path, 604800, { download: row.file_name })
    ]);
    return presentDocument(row, previewError ? null : preview.signedUrl, downloadError ? null : download.signedUrl);
  }));
}

export async function uploadDocument(userId, stageId, file, documentType = "preparacion") {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = `${userId}/${stageId}/${crypto.randomUUID()}_${safeName}`;
  const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type || "application/octet-stream", upsert: false });
  if (uploadError) throw uploadError;
  const { data, error } = await supabase.from("documentos_usuario").insert({
    user_id: userId, stage_id: stageId, file_name: file.name, storage_path: path,
    mime_type: file.type, size_bytes: file.size, document_type: documentType
  }).select().single();
  if (error) { await supabase.storage.from(BUCKET).remove([path]); throw error; }
  const [{ data: preview }, { data: download }] = await Promise.all([
    supabase.storage.from(BUCKET).createSignedUrl(path, 604800),
    supabase.storage.from(BUCKET).createSignedUrl(path, 604800, { download: file.name })
  ]);
  return presentDocument(data, preview?.signedUrl || null, download?.signedUrl || null);
}

export async function deleteDocument(userId, doc) {
  const { error: storageError } = await supabase.storage.from(BUCKET).remove([doc.storagePath]);
  if (storageError) throw storageError;
  const { error: rowError } = await supabase.from("documentos_usuario").delete().eq("id", doc.id).eq("user_id", userId);
  if (rowError) throw rowError;
}
