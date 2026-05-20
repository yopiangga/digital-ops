from pydantic import BaseModel, Field
from typing import Optional, Dict, Any, List
from datetime import date, datetime

# Auth Schemas
class LoginRequest(BaseModel):
    username: str
    password: str

class TokenResponse(BaseModel):
    access_token: str
    token_type: str
    role: str
    username: str

# Document Schemas
class DocumentMetadata(BaseModel):
    deskripsi: Optional[str] = None
    uploader: Optional[str] = None

class DocumentResponse(BaseModel):
    id: int
    nomor: str
    perihal: str
    kategori: str
    tanggal: date
    file_path: str
    metadata: Optional[Dict[str, Any]] = None
    created_at: str

class PaginatedDocumentsResponse(BaseModel):
    total: int
    page: int
    limit: int
    documents: List[DocumentResponse]

class DashboardStats(BaseModel):
    total_documents: int
    category_counts: Dict[str, int]
    recent_documents: List[DocumentResponse]
