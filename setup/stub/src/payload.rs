//! The installer attached to the end of the setup program.
//!
//! Layout of the final exe:  [stub program][payload][footer]
//! Footer (56 bytes): magic "KZSETUP1", payload length (u64 LE), installed size in bytes
//! (u64 LE), SHA-256 of the payload (32 bytes).
//!
//! The payload is the real NSIS installer. The stub reads it back, checks the hash, and
//! only then runs it, so a damaged or tampered download never starts.

use sha2::{Digest, Sha256};
use std::fs::File;
use std::io::{self, Read, Seek, SeekFrom, Write};
use std::path::Path;

pub const MAGIC: &[u8; 8] = b"KZSETUP1";
pub const FOOTER_LEN: u64 = 8 + 8 + 8 + 32;

#[derive(Debug, PartialEq)]
pub enum PayloadError {
    TooSmall,
    NoPayload,
    BadLength,
    HashMismatch,
    Io(String),
}

impl From<io::Error> for PayloadError {
    fn from(e: io::Error) -> Self {
        PayloadError::Io(e.to_string())
    }
}

#[derive(Debug, PartialEq, Clone)]
pub struct Footer {
    pub payload_len: u64,
    pub installed_bytes: u64,
    pub sha256: [u8; 32],
}

fn footer_bytes(f: &Footer) -> Vec<u8> {
    let mut v = Vec::with_capacity(FOOTER_LEN as usize);
    v.extend_from_slice(MAGIC);
    v.extend_from_slice(&f.payload_len.to_le_bytes());
    v.extend_from_slice(&f.installed_bytes.to_le_bytes());
    v.extend_from_slice(&f.sha256);
    v
}

/// Reads the footer of a file, or says there is no payload attached.
pub fn read_footer(file: &mut File) -> Result<Footer, PayloadError> {
    let size = file.metadata()?.len();
    if size < FOOTER_LEN {
        return Err(PayloadError::TooSmall);
    }
    file.seek(SeekFrom::Start(size - FOOTER_LEN))?;
    let mut buf = [0u8; FOOTER_LEN as usize];
    file.read_exact(&mut buf)?;
    if &buf[0..8] != MAGIC {
        return Err(PayloadError::NoPayload);
    }
    let payload_len = u64::from_le_bytes(buf[8..16].try_into().unwrap());
    let installed_bytes = u64::from_le_bytes(buf[16..24].try_into().unwrap());
    let mut sha256 = [0u8; 32];
    sha256.copy_from_slice(&buf[24..56]);
    if payload_len == 0 || payload_len > size - FOOTER_LEN {
        return Err(PayloadError::BadLength);
    }
    Ok(Footer { payload_len, installed_bytes, sha256 })
}

/// Copies the payload out to `dest` and checks its hash while copying. On a mismatch the
/// partial file is removed and nothing is left behind.
pub fn extract(exe: &Path, dest: &Path) -> Result<Footer, PayloadError> {
    let mut f = File::open(exe)?;
    let footer = read_footer(&mut f)?;
    let size = f.metadata()?.len();
    f.seek(SeekFrom::Start(size - FOOTER_LEN - footer.payload_len))?;
    let mut out = File::create(dest)?;
    let mut hasher = Sha256::new();
    let mut remaining = footer.payload_len;
    let mut buf = vec![0u8; 1 << 20];
    while remaining > 0 {
        let want = remaining.min(buf.len() as u64) as usize;
        let n = f.read(&mut buf[..want])?;
        if n == 0 {
            drop(out);
            let _ = std::fs::remove_file(dest);
            return Err(PayloadError::BadLength);
        }
        hasher.update(&buf[..n]);
        out.write_all(&buf[..n])?;
        remaining -= n as u64;
    }
    out.flush()?;
    drop(out);
    let digest: [u8; 32] = hasher.finalize().into();
    if digest != footer.sha256 {
        let _ = std::fs::remove_file(dest);
        return Err(PayloadError::HashMismatch);
    }
    Ok(footer)
}

/// Like `extract`, but returns a read-only handle that must be kept open until the installer
/// has finished. While it is open, Windows refuses writes to the file, so it cannot be swapped
/// for something else between the check and the run. The file is hashed again from that handle.
#[cfg(windows)]
pub fn extract_locked(exe: &Path, dest: &Path) -> Result<(Footer, File), PayloadError> {
    use std::os::windows::fs::OpenOptionsExt;
    let footer = extract(exe, dest)?;
    let mut locked = std::fs::OpenOptions::new().read(true).share_mode(1 /* FILE_SHARE_READ only */).open(dest)?;
    let mut hasher = Sha256::new();
    let mut buf = vec![0u8; 1 << 20];
    loop {
        let n = locked.read(&mut buf)?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    let digest: [u8; 32] = hasher.finalize().into();
    if digest != footer.sha256 {
        drop(locked);
        let _ = std::fs::remove_file(dest);
        return Err(PayloadError::HashMismatch);
    }
    Ok((footer, locked))
}

/// Builds the final setup program: the stub, then the installer, then the footer.
pub fn pack(stub: &Path, installer: &Path, out: &Path, installed_bytes: u64) -> Result<Footer, PayloadError> {
    let mut payload = Vec::new();
    File::open(installer)?.read_to_end(&mut payload)?;
    if payload.is_empty() {
        return Err(PayloadError::BadLength);
    }
    let sha256: [u8; 32] = Sha256::digest(&payload).into();
    let footer = Footer { payload_len: payload.len() as u64, installed_bytes, sha256 };
    let mut o = File::create(out)?;
    io::copy(&mut File::open(stub)?, &mut o)?;
    o.write_all(&payload)?;
    o.write_all(&footer_bytes(&footer))?;
    o.flush()?;
    Ok(footer)
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    fn write(p: &Path, data: &[u8]) {
        std::fs::write(p, data).unwrap();
    }

    #[test]
    fn pack_then_extract_round_trips() {
        let d = tempdir().unwrap();
        let (stub, inst, out, back) = (d.path().join("stub.exe"), d.path().join("inst.exe"), d.path().join("setup.exe"), d.path().join("back.exe"));
        let payload: Vec<u8> = (0..300_000u32).map(|i| (i % 251) as u8).collect();
        write(&stub, b"MZ-pretend-stub-program");
        write(&inst, &payload);
        let f = pack(&stub, &inst, &out, 987_654_321).unwrap();
        assert_eq!(f.payload_len, payload.len() as u64);
        assert_eq!(f.installed_bytes, 987_654_321);
        let g = extract(&out, &back).unwrap();
        assert_eq!(g, f);
        assert_eq!(std::fs::read(&back).unwrap(), payload);
    }

    #[test]
    fn the_stub_bytes_are_untouched() {
        let d = tempdir().unwrap();
        let (stub, inst, out) = (d.path().join("s"), d.path().join("i"), d.path().join("o"));
        write(&stub, b"STUB-BYTES");
        write(&inst, b"payload");
        pack(&stub, &inst, &out, 1).unwrap();
        assert!(std::fs::read(&out).unwrap().starts_with(b"STUB-BYTES"));
    }

    #[test]
    fn a_plain_exe_has_no_payload() {
        let d = tempdir().unwrap();
        let p = d.path().join("plain.exe");
        write(&p, &vec![7u8; 4096]);
        assert_eq!(read_footer(&mut File::open(&p).unwrap()), Err(PayloadError::NoPayload));
        let tiny = d.path().join("tiny");
        write(&tiny, b"abc");
        assert_eq!(read_footer(&mut File::open(&tiny).unwrap()), Err(PayloadError::TooSmall));
    }

    #[test]
    fn a_damaged_payload_is_refused_and_removed() {
        let d = tempdir().unwrap();
        let (stub, inst, out, back) = (d.path().join("s"), d.path().join("i"), d.path().join("o"), d.path().join("b"));
        write(&stub, b"STUB");
        write(&inst, &vec![1u8; 5000]);
        pack(&stub, &inst, &out, 1).unwrap();
        let mut bytes = std::fs::read(&out).unwrap();
        bytes[100] ^= 0xff; // flip one byte inside the payload
        write(&out, &bytes);
        assert_eq!(extract(&out, &back), Err(PayloadError::HashMismatch));
        assert!(!back.exists(), "no partial installer is left behind");
    }

    #[test]
    fn a_lying_length_is_refused() {
        let d = tempdir().unwrap();
        let p = d.path().join("liar.exe");
        let mut data = vec![0u8; 100];
        data.extend_from_slice(&footer_bytes(&Footer { payload_len: 999_999, installed_bytes: 1, sha256: [0; 32] }));
        write(&p, &data);
        assert_eq!(read_footer(&mut File::open(&p).unwrap()), Err(PayloadError::BadLength));
        let mut zero = vec![0u8; 100];
        zero.extend_from_slice(&footer_bytes(&Footer { payload_len: 0, installed_bytes: 1, sha256: [0; 32] }));
        write(&p, &zero);
        assert_eq!(read_footer(&mut File::open(&p).unwrap()), Err(PayloadError::BadLength));
    }

    #[cfg(windows)]
    #[test]
    fn a_locked_installer_cannot_be_changed_or_deleted_while_held() {
        let d = tempdir().unwrap();
        let (stub, inst, out, back) = (d.path().join("s"), d.path().join("i"), d.path().join("o"), d.path().join("b"));
        write(&stub, b"STUB");
        write(&inst, &vec![9u8; 4096]);
        pack(&stub, &inst, &out, 1).unwrap();
        let (_f, held) = extract_locked(&out, &back).unwrap();
        assert!(std::fs::OpenOptions::new().write(true).open(&back).is_err(), "writing is refused while held");
        assert!(std::fs::remove_file(&back).is_err(), "deleting is refused while held");
        assert_eq!(std::fs::read(&back).unwrap(), vec![9u8; 4096], "reading still works, the installer must be able to run");
        drop(held);
        assert!(std::fs::remove_file(&back).is_ok(), "released once setup is done with it");
    }

    #[test]
    fn an_empty_installer_is_not_packed() {
        let d = tempdir().unwrap();
        let (stub, inst, out) = (d.path().join("s"), d.path().join("i"), d.path().join("o"));
        write(&stub, b"STUB");
        write(&inst, b"");
        assert_eq!(pack(&stub, &inst, &out, 1), Err(PayloadError::BadLength));
    }
}
