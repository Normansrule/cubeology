//! `cubeology serve`: the web app on this computer only, with the solver behind `/api/`.
//!
//! * It listens on 127.0.0.1, so nothing else on the network can reach it.
//! * It answers only requests addressed to `127.0.0.1:PORT` or `localhost:PORT`, which stops a web page on another
//!   site from reaching it through a renamed address (DNS rebinding).
//! * `/api/` takes JSON from this app's own pages only: other origins, cross-site fetches, and simple form posts are
//!   refused.
//! * Every response carries the same Content-Security-Policy as the page: only its own files, no outside fonts,
//!   scripts, or connections.
//!
//! The web files are compiled in with `include_str!`, so the binary is the whole app. Without a WebAssembly build the
//! page finds `/api/health` and asks this server instead, so solving works in the downloaded app either way.

use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::process::Command;
use std::time::Duration;

use cube_core::api;

pub const DEFAULT_PORT: u16 = 8133;
const MAX_HEAD: usize = 16 * 1024;
const MAX_BODY: usize = 64 * 1024;

pub const CSP: &str = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self'; \
connect-src 'self'; worker-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

struct Asset {
    path: &'static str,
    body: &'static str,
    kind: &'static str,
}

const HTML: &str = "text/html; charset=utf-8";
const JS: &str = "text/javascript; charset=utf-8";
const JSON: &str = "application/json; charset=utf-8";

/// Every file the page loads. `tests/serve.rs` checks this list against the files in `web/`.
const ASSETS: &[Asset] = &[
    Asset {
        path: "/",
        body: include_str!("../../../web/index.html"),
        kind: HTML,
    },
    Asset {
        path: "/index.html",
        body: include_str!("../../../web/index.html"),
        kind: HTML,
    },
    Asset {
        path: "/app.css",
        body: include_str!("../../../web/app.css"),
        kind: "text/css; charset=utf-8",
    },
    Asset {
        path: "/app.js",
        body: include_str!("../../../web/app.js"),
        kind: JS,
    },
    Asset {
        path: "/cube.js",
        body: include_str!("../../../web/cube.js"),
        kind: JS,
    },
    Asset {
        path: "/stages.js",
        body: include_str!("../../../web/stages.js"),
        kind: JS,
    },
    Asset {
        path: "/view.js",
        body: include_str!("../../../web/view.js"),
        kind: JS,
    },
    Asset {
        path: "/engine.js",
        body: include_str!("../../../web/engine.js"),
        kind: JS,
    },
    Asset {
        path: "/worker.js",
        body: include_str!("../../../web/worker.js"),
        kind: JS,
    },
    Asset {
        path: "/guides.js",
        body: include_str!("../../../web/guides.js"),
        kind: JS,
    },
    Asset {
        path: "/lesson.js",
        body: include_str!("../../../web/lesson.js"),
        kind: JS,
    },
    Asset {
        path: "/nxn.js",
        body: include_str!("../../../web/nxn.js"),
        kind: JS,
    },
    Asset {
        path: "/bigview.js",
        body: include_str!("../../../web/bigview.js"),
        kind: JS,
    },
    Asset {
        path: "/bld.js",
        body: include_str!("../../../web/bld.js"),
        kind: JS,
    },
    Asset {
        path: "/puzzles.js",
        body: include_str!("../../../web/puzzles.js"),
        kind: JS,
    },
    Asset {
        path: "/icon.svg",
        body: include_str!("../../../web/icon.svg"),
        kind: "image/svg+xml",
    },
    Asset {
        path: "/vectors/pll.json",
        body: include_str!("../../../tests/vectors/pll.json"),
        kind: JSON,
    },
    Asset {
        path: "/vectors/oll.json",
        body: include_str!("../../../tests/vectors/oll.json"),
        kind: JSON,
    },
    Asset {
        path: "/vectors/trainer-algs.json",
        body: include_str!("../../../tests/vectors/trainer-algs.json"),
        kind: JSON,
    },
    Asset {
        path: "/vectors/cube2.json",
        body: include_str!("../../../tests/vectors/cube2.json"),
        kind: JSON,
    },
    Asset {
        path: "/vectors/cube4.json",
        body: include_str!("../../../tests/vectors/cube4.json"),
        kind: JSON,
    },
    Asset {
        path: "/vectors/blind.json",
        body: include_str!("../../../tests/vectors/blind.json"),
        kind: JSON,
    },
];

/// `cubeology serve [--port N] [--no-open]`
pub fn run(args: &[String]) -> Result<(), String> {
    let mut port = DEFAULT_PORT;
    let mut open = true;
    let mut i = 0;
    while i < args.len() {
        match args[i].as_str() {
            "--no-open" => open = false,
            "--port" => {
                i += 1;
                let v = args.get(i).ok_or("--port needs a number")?;
                port = v
                    .parse()
                    .map_err(|_| format!("--port needs a number from 0 to 65535, not {v:?}"))?;
            }
            other => {
                return Err(format!(
                    "serve does not know {other:?}; it takes --port N and --no-open"
                ))
            }
        }
        i += 1;
    }
    let listener = TcpListener::bind(("127.0.0.1", port))
        .map_err(|e| format!("cannot listen on 127.0.0.1:{port}: {e}"))?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let url = format!("http://127.0.0.1:{port}/");
    println!("Cubeology is at {url} (this computer only). Press Ctrl+C to stop.");
    let _tables = std::thread::spawn(cube_core::solver::warm_up);
    if open {
        open_browser(url);
    }
    for stream in listener.incoming().flatten() {
        let _worker = std::thread::spawn(move || handle(stream, port));
    }
    Ok(())
}

/// Opens the page in the default browser, on a thread of its own so a slow opener never holds up the server.
fn open_browser(url: String) {
    let _opener = std::thread::spawn(move || {
        let status = if cfg!(target_os = "macos") {
            Command::new("open").arg(&url).status()
        } else if cfg!(target_os = "windows") {
            Command::new("cmd")
                .args(["/C", "start", "", url.as_str()])
                .status()
        } else {
            Command::new("xdg-open").arg(&url).status()
        };
        if !status.is_ok_and(|s| s.success()) {
            println!("Open {url} in your browser.");
        }
    });
}

struct Request {
    method: String,
    path: String,
    headers: Vec<(String, String)>,
    body: Vec<u8>,
}

impl Request {
    fn header(&self, name: &str) -> Option<&str> {
        self.headers
            .iter()
            .find(|(k, _)| k.eq_ignore_ascii_case(name))
            .map(|(_, v)| v.as_str())
    }
    fn header_count(&self, name: &str) -> usize {
        self.headers
            .iter()
            .filter(|(k, _)| k.eq_ignore_ascii_case(name))
            .count()
    }
}

struct Response {
    status: u16,
    kind: &'static str,
    body: Vec<u8>,
}

impl Response {
    fn text(status: u16, message: &str) -> Response {
        Response {
            status,
            kind: "text/plain; charset=utf-8",
            body: format!("{message}\n").into_bytes(),
        }
    }
    fn json(status: u16, body: String) -> Response {
        Response {
            status,
            kind: JSON,
            body: body.into_bytes(),
        }
    }
}

fn handle(mut stream: TcpStream, port: u16) {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(10)));
    let _ = stream.set_write_timeout(Some(Duration::from_secs(10)));
    let (response, head_only) = match read_request(&stream) {
        Ok(req) => (respond(&req, port), req.method == "HEAD"),
        Err(status) => (Response::text(status, reason(status)), false),
    };
    let _ = write_response(&mut stream, &response, head_only);
}

fn read_request(stream: &TcpStream) -> Result<Request, u16> {
    let mut reader = BufReader::new(stream);
    let mut head = Vec::new();
    loop {
        let mut line = Vec::new();
        let n = reader
            .by_ref()
            .take(MAX_HEAD as u64)
            .read_until(b'\n', &mut line)
            .map_err(|_| 400u16)?;
        if n == 0 {
            return Err(400);
        }
        head.extend_from_slice(&line);
        if head.len() > MAX_HEAD {
            return Err(431);
        }
        if line == b"\r\n" || line == b"\n" {
            break;
        }
    }
    let head = String::from_utf8(head).map_err(|_| 400u16)?;
    let mut lines = head.lines();
    let mut first = lines.next().unwrap_or("").split(' ');
    let method = first.next().unwrap_or("").to_string();
    let path = first.next().unwrap_or("").to_string();
    let headers: Vec<(String, String)> = lines
        .filter_map(|l| l.split_once(':'))
        .map(|(k, v)| (k.trim().to_string(), v.trim().to_string()))
        .collect();
    let mut req = Request {
        method,
        path,
        headers,
        body: Vec::new(),
    };
    let length: usize = match req.header("content-length") {
        Some(v) => v.parse().map_err(|_| 400u16)?,
        None => 0,
    };
    if length > MAX_BODY {
        return Err(413);
    }
    req.body = vec![0u8; length];
    reader.read_exact(&mut req.body).map_err(|_| 400u16)?;
    Ok(req)
}

fn respond(req: &Request, port: u16) -> Response {
    let ours = [format!("127.0.0.1:{port}"), format!("localhost:{port}")];
    let host_ok = req.header_count("host") == 1
        && req
            .header("host")
            .is_some_and(|h| ours.iter().any(|o| o.eq_ignore_ascii_case(h)));
    if !host_ok {
        return Response::text(
            403,
            &format!("This server answers only to 127.0.0.1:{port} and localhost:{port}."),
        );
    }
    let path = req.path.split('?').next().unwrap_or("");
    if let Some(question) = path.strip_prefix("/api/") {
        return api_response(req, question, &ours);
    }
    match req.method.as_str() {
        "GET" | "HEAD" => match ASSETS.iter().find(|a| a.path == path) {
            Some(a) => Response {
                status: 200,
                kind: a.kind,
                body: a.body.as_bytes().to_vec(),
            },
            None => Response::text(404, "There is no such page here."),
        },
        _ => Response::text(405, "Only GET and HEAD reach the pages."),
    }
}

fn api_response(req: &Request, question: &str, ours: &[String; 2]) -> Response {
    if let Some(origin) = req.header("origin") {
        let allowed = ours
            .iter()
            .any(|o| origin.eq_ignore_ascii_case(&format!("http://{o}")));
        if !allowed {
            return Response::text(403, "The API answers this app's own pages only.");
        }
    }
    if req
        .header("sec-fetch-site")
        .is_some_and(|s| s.eq_ignore_ascii_case("cross-site"))
    {
        return Response::text(403, "The API answers this app's own pages only.");
    }
    if question == "health" {
        let body = serde_json::json!({ "ok": true, "backend": "cubeology", "version": env!("CARGO_PKG_VERSION") });
        return Response::json(200, body.to_string());
    }
    if !api::QUESTIONS.contains(&question) {
        return Response::json(
            404,
            api::refusal_text(&format!("there is no question called {question:?}")),
        );
    }
    if req.method != "POST" {
        return Response::text(405, "Ask the API with POST.");
    }
    let json_body = req.header("content-type").is_some_and(|t| {
        t.trim()
            .to_ascii_lowercase()
            .starts_with("application/json")
    });
    if !json_body {
        return Response::text(415, "Send the question as application/json.");
    }
    match std::str::from_utf8(&req.body) {
        Ok(text) => Response::json(200, api::call_text(question, text)),
        Err(_) => Response::json(400, api::refusal_text("the request is not UTF-8 text")),
    }
}

fn reason(status: u16) -> &'static str {
    match status {
        200 => "OK",
        400 => "Bad Request",
        403 => "Forbidden",
        404 => "Not Found",
        405 => "Method Not Allowed",
        413 => "Content Too Large",
        415 => "Unsupported Media Type",
        431 => "Request Header Fields Too Large",
        _ => "Error",
    }
}

fn write_response(stream: &mut TcpStream, r: &Response, head_only: bool) -> std::io::Result<()> {
    let head = format!(
        "HTTP/1.1 {} {}\r\nContent-Type: {}\r\nContent-Length: {}\r\nContent-Security-Policy: {CSP}\r\n\
         X-Content-Type-Options: nosniff\r\nReferrer-Policy: no-referrer\r\nX-Frame-Options: DENY\r\n\
         Cross-Origin-Opener-Policy: same-origin\r\nCross-Origin-Resource-Policy: same-origin\r\n\
         Cache-Control: no-store\r\nConnection: close\r\n\r\n",
        r.status,
        reason(r.status),
        r.kind,
        r.body.len(),
    );
    stream.write_all(head.as_bytes())?;
    if !head_only {
        stream.write_all(&r.body)?;
    }
    stream.flush()
}
