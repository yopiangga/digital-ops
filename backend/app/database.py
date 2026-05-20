import sqlite3
import os
import json
import hashlib
from datetime import date

DB_PATH = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "digital_ops.db"))
STORAGE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "storage"))

def hash_password(password: str) -> str:
    # 16-byte cryptographically secure random salt
    salt = os.urandom(16)
    db_hash = hashlib.pbkdf2_hmac('sha256', password.encode('utf-8'), salt, 100000)
    return salt.hex() + ":" + db_hash.hex()

def get_db_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    # Make sure storage dir exists
    os.makedirs(os.path.join(STORAGE_DIR, "documents"), exist_ok=True)
    
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # 1. Create users table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL -- admin, viewer
    );
    """)
    
    # 2. Create documents table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS documents (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nomor TEXT NOT NULL,
        perihal TEXT NOT NULL,
        kategori TEXT NOT NULL,
        tanggal DATE NOT NULL,
        file_path TEXT NOT NULL,
        metadata TEXT, -- JSON format metadata
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
    """)
    
    # 3. Create virtual table for Full Text Search (FTS5)
    cursor.execute("""
    CREATE VIRTUAL TABLE IF NOT EXISTS documents_fts USING fts5(
        nomor, 
        perihal, 
        kategori, 
        content='documents', 
        content_rowid='id'
    );
    """)
    
    # 4. Create triggers to sync documents table with FTS5 table
    cursor.execute("""
    CREATE TRIGGER IF NOT EXISTS documents_ai AFTER INSERT ON documents BEGIN
        INSERT INTO documents_fts(rowid, nomor, perihal, kategori) 
        VALUES (new.id, new.nomor, new.perihal, new.kategori);
    END;
    """)
    
    cursor.execute("""
    CREATE TRIGGER IF NOT EXISTS documents_ad AFTER DELETE ON documents BEGIN
        INSERT INTO documents_fts(documents_fts, rowid, nomor, perihal, kategori) 
        VALUES('delete', old.id, old.nomor, old.perihal, old.kategori);
    END;
    """)
    
    cursor.execute("""
    CREATE TRIGGER IF NOT EXISTS documents_au AFTER UPDATE ON documents BEGIN
        INSERT INTO documents_fts(documents_fts, rowid, nomor, perihal, kategori) 
        VALUES('delete', old.id, old.nomor, old.perihal, old.kategori);
        INSERT INTO documents_fts(rowid, nomor, perihal, kategori) 
        VALUES (new.id, new.nomor, new.perihal, new.kategori);
    END;
    """)
    
    conn.commit()
    
    # Seed initial users if they don't exist
    cursor.execute("SELECT COUNT(*) FROM users")
    if cursor.fetchone()[0] == 0:
        admin_hash = hash_password("admin123")
        viewer_hash = hash_password("viewer123")
        
        cursor.execute("INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)", 
                       ("admin", admin_hash, "admin"))
        cursor.execute("INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)", 
                       ("viewer", viewer_hash, "viewer"))
        conn.commit()
        print("Initial users seeded successfully.")
        
    # Seed some sample document metadata if empty
    cursor.execute("SELECT COUNT(*) FROM documents")
    if cursor.fetchone()[0] == 0:
        sample_docs = [
            ("001/SPK/DIR/2026", "Surat Perjanjian Kerja Sama Pengembangan API Pembayaran", "Kontrak", "2026-02-15", "documents/2026/spk_api_pembayaran.pdf", {"deskripsi": "Kerja sama pengembangan sistem API gateway pembayaran dengan vendor pihak ketiga."}),
            ("002/INV/FIN/2026", "Invoice Pembelian Perangkat Keras Server Utama", "Keuangan", "2026-03-10", "documents/2026/invoice_server.pdf", {"deskripsi": "Invoice pengadaan server rackmount Dell PowerEdge."}),
            ("003/SK/HRD/2026", "Surat Keputusan Pengangkatan Karyawan Tetap Divisi IT", "SK", "2026-04-01", "documents/2026/sk_pengangkatan_it.pdf", {"deskripsi": "Surat keputusan direksi tentang pengangkatan staff IT baru."}),
            ("004/MOU/DIR/2026", "Nota Kesepahaman MOU Pemasaran Digital dengan Cipta Media", "MOU", "2026-05-02", "documents/2026/mou_cipta_media.pdf", {"deskripsi": "MOU pemasaran bersama dan strategi branding untuk produk baru."}),
        ]
        
        for nomor, perihal, kategori, tanggal, file_path, meta in sample_docs:
            cursor.execute("""
            INSERT INTO documents (nomor, perihal, kategori, tanggal, file_path, metadata)
            VALUES (?, ?, ?, ?, ?, ?)
            """, (nomor, perihal, kategori, tanggal, file_path, json.dumps(meta)))
            
        conn.commit()
        print("Sample documents seeded successfully.")
        
        # Let's create dummy files so previews don't break immediately
        for _, _, _, _, rel_path, _ in sample_docs:
            abs_file_path = os.path.join(STORAGE_DIR, rel_path)
            os.makedirs(os.path.dirname(abs_file_path), exist_ok=True)
            if not os.path.exists(abs_file_path):
                with open(abs_file_path, "w") as f:
                    f.write("%PDF-1.4\n% Mock PDF File for " + rel_path)
    
    conn.close()

if __name__ == "__main__":
    init_db()
