/** Keep the former Silba reader address on the shared, editable Nodebog. */
import {readFile, writeFile, mkdir} from "node:fs/promises";
import path from "node:path";
const root = path.resolve(import.meta.dirname, "..");
const plugin = JSON.parse(await readFile(path.join(root, "plugins/abc/plugin-info.json"), "utf8"));
const target = "../index.html?v=" + encodeURIComponent(plugin.version) + "#" + encodeURIComponent("Repertoire – Nodebog");
const html = `<!doctype html>
<html lang="da">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Silba Ätno · Nodebog</title>
<meta http-equiv="refresh" content="0;url=${target}">
<link rel="canonical" href="${target}">
<script>location.replace(${JSON.stringify(target)});</script>
<style>body{margin:0;padding:3rem 1.5rem;background:#f7f5ef;color:#253d32;font:18px/1.5 system-ui,sans-serif}main{max-width:36rem;margin:auto}a{color:inherit}</style>
</head>
<body><main><h1>Silba Ätno</h1><p><a href="${target}">Åbn nodebogen</a></p></main></body>
</html>
`;
const destination = path.join(root, "editions/silba-atno-repertoire/site/index.html");
await mkdir(path.dirname(destination), {recursive:true});
await writeFile(destination, html);
console.log("Silba reader address opens the shared Nodebog with ABC", plugin.version);
