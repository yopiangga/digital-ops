import sys
import os
# Auto-resolve PYTHONPATH dynamically to prevent ModuleNotFoundError
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

import json
import shutil
from datetime import datetime, date
from typing import Optional, List, Dict, Any
from fastapi import FastAPI, Depends, HTTPException, status, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles

from app.database import get_db_connection, init_db, STORAGE_DIR
from app.auth import (
    verify_password, 
    create_access_token, 
    get_current_user, 
    admin_only, 
    any_role
)
from app.models import (
    LoginRequest, 
    TokenResponse, 
    DocumentResponse, 
    PaginatedDocumentsResponse,
    DashboardStats
)

# Initialize FastAPI App
app = FastAPI(title="Digital OPS API", version="1.0.0")

# Setup CORS for frontend communication
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # In development, allow all
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize Database on Startup
@app.on_event("startup")
def startup_event():
    init_db()

# Serve files for previews safely
# In production this might be configured at the proxy layer (e.g. Nginx), but serving via FastAPI is highly portable and secure
app.mount("/static-storage", StaticFiles(directory=STORAGE_DIR), name="storage")

# Convert Row to dict / DocumentResponse
def row_to_doc(row) -> Dict[str, Any]:
    meta_val = row["metadata"]
    metadata_dict = {}
    if meta_val:
        try:
            metadata_dict = json.loads(meta_val)
        except Exception:
            pass
            
    # Format created_at if present
    created_at_str = ""
    if "created_at" in row.keys() and row["created_at"]:
        created_at_str = row["created_at"]
        
    return {
        "id": row["id"],
        "nomor": row["nomor"],
        "perihal": row["perihal"],
        "kategori": row["kategori"],
        "tanggal": row["tanggal"],
        "file_path": row["file_path"],
        "metadata": metadata_dict,
        "created_at": created_at_str
    }

# --- Authentication Endpoint ---
@app.post("/api/auth/login", response_model=TokenResponse)
def login(login_data: LoginRequest):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM users WHERE username = ?", (login_data.username,))
    user = cursor.fetchone()
    conn.close()
    
    if not user or not verify_password(login_data.password, user["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
        
    access_token = create_access_token(
        data={"sub": user["username"], "role": user["role"], "id": user["id"]}
    )
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "role": user["role"],
        "username": user["username"]
    }

# Get info of current logged in user
@app.get("/api/auth/me")
def get_me(current_user: Dict[str, Any] = Depends(get_current_user)):
    return current_user

# --- Dashboard Stats Endpoint ---
@app.get("/api/dashboard/stats", response_model=DashboardStats)
def get_dashboard_stats(current_user: Dict[str, Any] = Depends(any_role)):
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # 1. Total documents
    cursor.execute("SELECT COUNT(*) FROM documents")
    total_documents = cursor.fetchone()[0]
    
    # 2. Document categorization counts
    cursor.execute("SELECT kategori, COUNT(*) as cnt FROM documents GROUP BY kategori")
    category_counts = {row["kategori"]: row["cnt"] for row in cursor.fetchall()}
    
    # 3. 5 Most recent documents
    cursor.execute("SELECT * FROM documents ORDER BY created_at DESC LIMIT 5")
    recent_rows = cursor.fetchall()
    recent_documents = [row_to_doc(r) for r in recent_rows]
    
    conn.close()
    
    return {
        "total_documents": total_documents,
        "category_counts": category_counts,
        "recent_documents": recent_documents
    }

# --- Documents CRUD & FTS Search API ---

# 1. Upload Document + Metadata (Admin Only)
@app.post("/api/documents", response_model=DocumentResponse)
def upload_document(
    nomor: str = Form(...),
    perihal: str = Form(...),
    kategori: str = Form(...),
    tanggal: str = Form(...),
    deskripsi: Optional[str] = Form(None),
    file: UploadFile = File(...),
    current_user: Dict[str, Any] = Depends(admin_only)
):
    # Validate extension
    allowed_extensions = {".pdf", ".docx", ".xlsx", ".png", ".jpg", ".jpeg"}
    _, ext = os.path.splitext(file.filename.lower())
    if ext not in allowed_extensions:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"File extension {ext} not allowed. Supported: PDF, DOCX, XLSX, images (PNG, JPG)."
        )
        
    # Organize path: storage/documents/<year>/<filename>
    try:
        doc_date = datetime.strptime(tanggal, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid date format. Expected YYYY-MM-DD"
        )
        
    year_folder = str(doc_date.year)
    dest_dir = os.path.join(STORAGE_DIR, "documents", year_folder)
    os.makedirs(dest_dir, exist_ok=True)
    
    # Handle filename collision
    filename = file.filename
    dest_path = os.path.join(dest_dir, filename)
    counter = 1
    while os.path.exists(dest_path):
        name_part, ext_part = os.path.splitext(file.filename)
        filename = f"{name_part}_{counter}{ext_part}"
        dest_path = os.path.join(dest_dir, filename)
        counter += 1
        
    # Save file to disk
    try:
        with open(dest_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to save file: {str(e)}"
        )
        
    # Relative path to store in database (e.g. documents/2026/file.pdf)
    db_relative_path = f"documents/{year_folder}/{filename}"
    
    # Store metadata JSON
    metadata_dict = {
        "deskripsi": deskripsi,
        "uploader": current_user["username"]
    }
    metadata_json = json.dumps(metadata_dict)
    
    # Insert in SQLite db (this will trigger FTS5 index update automatically)
    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        cursor.execute("""
        INSERT INTO documents (nomor, perihal, kategori, tanggal, file_path, metadata)
        VALUES (?, ?, ?, ?, ?, ?)
        """, (nomor, perihal, kategori, tanggal, db_relative_path, metadata_json))
        doc_id = cursor.lastrowid
        conn.commit()
        
        cursor.execute("SELECT * FROM documents WHERE id = ?", (doc_id,))
        new_row = cursor.fetchone()
        return row_to_doc(new_row)
    except Exception as e:
        # Cleanup file if db insert fails
        if os.path.exists(dest_path):
            os.remove(dest_path)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Database insertion failed: {str(e)}"
        )
    finally:
        conn.close()

# 2. List & Full Text Search with Filters (Any authenticated user)
@app.get("/api/documents", response_model=PaginatedDocumentsResponse)
def list_documents(
    q: Optional[str] = None, # Search term
    kategori: Optional[str] = None,
    tanggal_mulai: Optional[str] = None,
    tanggal_akhir: Optional[str] = None,
    page: int = 1,
    limit: int = 10,
    current_user: Dict[str, Any] = Depends(any_role)
):
    offset = (page - 1) * limit
    
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # Construct base query and FTS5 where clause
    # Use SQLite FTS5 for search if 'q' is present
    where_clauses = []
    params = []
    
    if q and q.strip():
        # Sanitize query and perform prefix/partial matching with SQLite FTS5
        # We append a '*' to terms to allow partial matching (e.g. SPK* or kerja*)
        terms = [f"{t}*" for t in q.strip().split() if t]
        fts_query = " AND ".join(terms) if terms else ""
        
        if fts_query:
            where_clauses.append("id IN (SELECT rowid FROM documents_fts WHERE documents_fts MATCH ?)")
            params.append(fts_query)
            
    if kategori and kategori.strip():
        where_clauses.append("kategori = ?")
        params.append(kategori.strip())
        
    if tanggal_mulai:
        where_clauses.append("tanggal >= ?")
        params.append(tanggal_mulai)
        
    if tanggal_akhir:
        where_clauses.append("tanggal <= ?")
        params.append(tanggal_akhir)
        
    where_str = ""
    if where_clauses:
        where_str = "WHERE " + " AND ".join(where_clauses)
        
    # 1. Count total records
    count_sql = f"SELECT COUNT(*) FROM documents {where_str}"
    cursor.execute(count_sql, params)
    total_count = cursor.fetchone()[0]
    
    # 2. Get records (ordered by date and ID descending)
    data_sql = f"""
    SELECT * FROM documents 
    {where_str} 
    ORDER BY tanggal DESC, id DESC 
    LIMIT ? OFFSET ?
    """
    cursor.execute(data_sql, params + [limit, offset])
    rows = cursor.fetchall()
    
    conn.close()
    
    documents = [row_to_doc(r) for r in rows]
    
    return {
        "total": total_count,
        "page": page,
        "limit": limit,
        "documents": documents
    }

# 3. Retrieve Single Document Details
@app.get("/api/documents/{doc_id}", response_model=DocumentResponse)
def get_document(doc_id: int, current_user: Dict[str, Any] = Depends(any_role)):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM documents WHERE id = ?", (doc_id,))
    row = cursor.fetchone()
    conn.close()
    
    if not row:
        raise HTTPException(status_code=404, detail="Document not found")
        
    return row_to_doc(row)

# 4. Delete Document (Admin Only)
@app.delete("/api/documents/{doc_id}")
def delete_document(doc_id: int, current_user: Dict[str, Any] = Depends(admin_only)):
    conn = get_db_connection()
    cursor = conn.cursor()
    
    cursor.execute("SELECT * FROM documents WHERE id = ?", (doc_id,))
    row = cursor.fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Document not found")
        
    # Delete from main table (Triggers will auto-delete FTS5 index record)
    cursor.execute("DELETE FROM documents WHERE id = ?", (doc_id,))
    conn.commit()
    conn.close()
    
    # Attempt to delete file from disk
    abs_file_path = os.path.join(STORAGE_DIR, row["file_path"])
    if os.path.exists(abs_file_path):
        try:
            os.remove(abs_file_path)
        except Exception:
            pass # Keep silent if disk cleanup fails but DB is successfully updated
            
    return {"status": "success", "message": f"Document ID {doc_id} deleted successfully"}

# 5. In-Browser Inline Preview
@app.get("/api/documents/preview/{doc_id}")
def preview_document(doc_id: int, current_user: Dict[str, Any] = Depends(any_role)):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT file_path FROM documents WHERE id = ?", (doc_id,))
    row = cursor.fetchone()
    conn.close()
    
    if not row:
        raise HTTPException(status_code=404, detail="Document not found")
        
    abs_file_path = os.path.join(STORAGE_DIR, row["file_path"])
    if not os.path.exists(abs_file_path):
        raise HTTPException(status_code=404, detail="Physical document file missing on server")
        
    # Return inline disposition for rendering in browser iframe
    return FileResponse(
        abs_file_path,
        media_type="application/pdf" if abs_file_path.endswith(".pdf") else "application/octet-stream",
        filename=os.path.basename(abs_file_path),
        content_disposition_type="inline"
    )

# 6. Direct Download Attachment
@app.get("/api/documents/download/{doc_id}")
def download_document(doc_id: int, current_user: Dict[str, Any] = Depends(any_role)):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT file_path FROM documents WHERE id = ?", (doc_id,))
    row = cursor.fetchone()
    conn.close()
    
    if not row:
        raise HTTPException(status_code=404, detail="Document not found")
        
    abs_file_path = os.path.join(STORAGE_DIR, row["file_path"])
    if not os.path.exists(abs_file_path):
        raise HTTPException(status_code=404, detail="Physical document file missing on server")
        
    # Return attachment disposition to force browser download dialog
    return FileResponse(
        abs_file_path,
        filename=os.path.basename(abs_file_path),
        content_disposition_type="attachment"
    )

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
