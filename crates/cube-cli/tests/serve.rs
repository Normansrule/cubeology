//! `cubeology serve`, over real sockets: the pages, the API, and the requests it must refuse.

use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpStream;
use std::path::Path;
use std::process::{Child, Command, Stdio};

use serde_json::Value;

/// The server, stopped when the test ends however it ends.
struct Server {
    child: Child,
    port: u16,
}

impl Drop for Server {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

fn start() -> Server {
    let mut child = Command::new(env!("CARGO_BIN_EXE_cubeology"))
        .args(["serve", "--port", "0", "--no-open"])
        .stdout(Stdio::piped())
        .spawn()
        .expect("cubeology serve starts");
    let mut line = String::new();
    BufReader::new(child.stdout.take().expect("stdout"))
        .read_line(&mut line)
        .expect("the first line");
    let port = line
        .split("http://127.0.0.1:")
        .nth(1)
        .and_then(|rest| rest.split('/').next())
        .and_then(|p| p.parse().ok())
        .unwrap_or_else(|| panic!("the first line names the address: {line:?}"));
    Server { child, port }
}

struct Reply {
    status: u16,
    head: String,
    body: Vec<u8>,
}

fn send(port: u16, request: &str) -> Reply {
    let mut s = TcpStream::connect(("127.0.0.1", port)).expect("connect");
    s.write_all(request.as_bytes()).expect("send");
    let mut raw = Vec::new();
    s.read_to_end(&mut raw).expect("read");
    let split = raw
        .windows(4)
        .position(|w| w == b"\r\n\r\n")
        .expect("a head and a body");
    let head = String::from_utf8_lossy(&raw[..split]).into_owned();
    let status = head
        .split(' ')
        .nth(1)
        .and_then(|c| c.parse().ok())
        .expect("a status code");
    Reply {
        status,
        head,
        body: raw[split + 4..].to_vec(),
    }
}

fn get(port: u16, path: &str, host: &str) -> Reply {
    send(
        port,
        &format!("GET {path} HTTP/1.1\r\nHost: {host}\r\nConnection: close\r\n\r\n"),
    )
}

fn post(port: u16, question: &str, body: &str, extra: &str) -> Reply {
    send(
        port,
        &format!(
            "POST /api/{question} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nContent-Type: application/json\r\n{extra}Content-Length: {}\r\nConnection: close\r\n\r\n{body}",
            body.len()
        ),
    )
}

fn json(r: &Reply) -> Value {
    serde_json::from_slice(&r.body).expect("a JSON body")
}

/// Every file under `dir` that the page can load, as a path relative to `web/` with forward slashes.
fn collect(dir: &Path, prefix: &str, out: &mut Vec<String>) {
    for entry in std::fs::read_dir(dir).expect("a folder of web/") {
        let path = entry.expect("an entry").path();
        let name = path.file_name().and_then(|n| n.to_str()).expect("a name");
        if name.starts_with('.') || name.ends_with(".wasm") {
            continue;
        }
        if path.is_dir() {
            collect(&path, &format!("{prefix}{name}/"), out);
        } else {
            out.push(format!("{prefix}{name}"));
        }
    }
}

#[test]
fn the_page_and_the_server_have_the_same_policy() {
    let server = start();
    let home = get(server.port, "/", &format!("127.0.0.1:{}", server.port));
    let sent = home
        .head
        .lines()
        .find_map(|l| l.strip_prefix("Content-Security-Policy: "))
        .expect("a policy header");
    let page = String::from_utf8(home.body).expect("the page is UTF-8");
    let written = page
        .split("http-equiv=\"Content-Security-Policy\" content=\"")
        .nth(1)
        .and_then(|rest| rest.split('"').next())
        .expect("a policy in the page");
    // a page cannot say who may frame it; only the header can
    assert_eq!(format!("{written}; frame-ancestors 'none'"), sent);
    assert!(sent.contains("font-src 'self'"), "{sent}");
}

#[test]
fn it_serves_every_web_file_with_the_policy() {
    let server = start();
    let host = format!("127.0.0.1:{}", server.port);
    let home = get(server.port, "/", &host);
    assert_eq!(home.status, 200);
    assert!(
        home.head
            .contains("Content-Security-Policy: default-src 'none'"),
        "{}",
        home.head
    );
    assert!(home.head.contains("X-Content-Type-Options: nosniff"));
    assert!(String::from_utf8_lossy(&home.body).contains("<title>Cubeology"));

    // every file in web/ (the WebAssembly is built separately and is not compiled in) is served as it is on disk
    let web = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../web");
    let mut files = Vec::new();
    collect(&web, "", &mut files);
    let served = files.len();
    for name in &files {
        let r = get(server.port, &format!("/{name}"), &host);
        assert_eq!(r.status, 200, "{name} is not compiled into the server");
        assert_eq!(
            r.body,
            std::fs::read(web.join(name)).expect("the file"),
            "{name} differs from web/"
        );
    }
    assert!(
        files.iter().any(|f| f.starts_with("fonts/")),
        "the walk goes into folders: {files:?}"
    );
    assert!(served >= 10, "only {served} files found in web/");
    for name in [
        "pll.json",
        "oll.json",
        "trainer-algs.json",
        "cube2.json",
        "cube4.json",
        "blind.json",
    ] {
        assert_eq!(
            get(server.port, &format!("/vectors/{name}"), &host).status,
            200,
            "{name}"
        );
    }
    assert_eq!(
        get(
            server.port,
            "/index.html",
            &format!("localhost:{}", server.port)
        )
        .status,
        200
    );
}

#[test]
fn it_refuses_other_hosts_paths_and_origins() {
    let server = start();
    let port = server.port;
    assert_eq!(
        get(port, "/", &format!("evil.example:{port}")).status,
        403,
        "a rebinding host is refused"
    );
    assert_eq!(
        get(port, "/", "127.0.0.1:1").status,
        403,
        "the wrong port is refused"
    );
    assert_eq!(
        send(port, "GET / HTTP/1.1\r\nConnection: close\r\n\r\n").status,
        403,
        "no Host is refused"
    );
    let host = format!("127.0.0.1:{port}");
    assert_eq!(get(port, "/nope", &host).status, 404);
    assert_eq!(get(port, "/../Cargo.toml", &host).status, 404);
    assert_eq!(
        get(port, "/api/solve", &host).status,
        405,
        "the API takes POST"
    );
    let foreign = post(port, "check", "{}", "Origin: https://evil.example\r\n");
    assert_eq!(
        foreign.status, 403,
        "another site's page cannot ask the API"
    );
    let cross = post(port, "check", "{}", "Sec-Fetch-Site: cross-site\r\n");
    assert_eq!(cross.status, 403);
    let form = send(
        port,
        &format!("POST /api/check HTTP/1.1\r\nHost: {host}\r\nContent-Type: text/plain\r\nContent-Length: 2\r\nConnection: close\r\n\r\n{{}}"),
    );
    assert_eq!(form.status, 415, "a simple form post is refused");
}

#[test]
fn the_api_answers_like_the_core() {
    let server = start();
    let port = server.port;
    let health = get(port, "/api/health", &format!("127.0.0.1:{port}"));
    assert_eq!(json(&health)["backend"], "cubeology");
    let own = format!("Origin: http://127.0.0.1:{port}\r\n");
    let check = json(&post(
        port,
        "check",
        r#"{"facelets":"UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB"}"#,
        &own,
    ));
    assert_eq!(check["solvable"], true);
    let order = json(&post(port, "analyze", r#"{"moves":"R U R' U'"}"#, ""));
    assert_eq!(order["order"], 6);
    let solve = json(&post(port, "solve", r#"{"moves":"R U F"}"#, ""));
    let mut cube = cube_core::Facelets::after(&cube_core::parse("R U F").unwrap());
    cube.apply_all(&cube_core::parse(solve["solution"].as_str().unwrap()).unwrap());
    assert!(cube.is_solved(), "the server's solution solves the cube");
    let unknown = post(port, "nonsense", "{}", "");
    assert_eq!(unknown.status, 404);
    assert_eq!(json(&unknown)["ok"], false);
}
