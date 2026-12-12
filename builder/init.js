const axios = require("axios").default;
const path = require("path");
const fs = require("fs");
const setPic = require("./getPic");
const genIndex = require("./genIndex");
const {
  generateMarkupLocal,
  generateMarkupRemote,
} = require("./generateMarkup");

require("dotenv").config();

if (!process.env.NAME) throw new Error("Please specify NAME in environment.");
if (!process.env.PIC) throw new Error("Please specify PIC in environment.");

const picPath = process.env.PIC;
const msgPath = process.env.SCROLL_MSG;

//Local initialization
const setLocalData = async () => {
  try {
    const pic = path.join(__dirname, "../local/", picPath);
    let markup = "";
    if (msgPath) {
      const text = fs.readFileSync(path.join(__dirname, "../local/", msgPath), {
        encoding: "utf-8",
      });
      markup = generateMarkupLocal(text);
    }
    await setPic(pic);
    genIndex(markup);
  } catch (e) {
    throw new Error(e.message);
  }
};

//Remote initialization
// Each value may be a web address or the name of a file committed to the repo
// (looked up in ./local and ./src/resources/img).
const isUrl = (value) => /^https?:\/\//i.test(value);

const resolveRepoFile = (name, label) => {
  const candidates = [
    path.join(__dirname, "../local/", name),
    path.join(__dirname, "../src/resources/img/", name),
    path.join(__dirname, "../", name),
  ];
  // Tolerate .jpg/.jpeg mix-ups (e.g. "photo.jpeg" when the file is "photo.jpg")
  const alternates = candidates.map((file) =>
    /\.jpeg$/i.test(file)
      ? file.replace(/\.jpeg$/i, ".jpg")
      : file.replace(/\.jpg$/i, ".jpeg")
  );
  let found = candidates.find((file) => fs.existsSync(file));
  if (!found) {
    found = alternates.find((file) => fs.existsSync(file));
    if (found)
      console.warn(
        `${label}: "${name}" not found, using ${path.relative(path.join(__dirname, ".."), found)} instead.`
      );
  }
  if (!found)
    throw new Error(
      `${label} is set to "${name}", which is neither a web address (https://...) nor a file in ./local or ./src/resources/img.`
    );
  return found;
};

const setRemoteData = async () => {
  let pic;
  if (isUrl(picPath)) {
    const res = await axios.get(picPath, { responseType: "arraybuffer" });
    pic = res.data;
  } else {
    pic = resolveRepoFile(picPath, "PIC");
  }

  let markup = "";
  if (msgPath) {
    if (isUrl(msgPath)) {
      const article = msgPath.split("/").pop();
      const res = await axios.get(
        `https://api.telegra.ph/getPage/${article}?return_content=true`
      );
      if (!res.data || !res.data.result)
        throw new Error(
          `Could not load the telegra.ph article from SCROLL_MSG (${msgPath}).`
        );
      markup = res.data.result.content.reduce(
        (string, node) => string + generateMarkupRemote(node),
        ""
      );
    } else {
      const text = fs.readFileSync(resolveRepoFile(msgPath, "SCROLL_MSG"), {
        encoding: "utf-8",
      });
      markup = generateMarkupLocal(text);
    }
  }
  await setPic(pic);
  genIndex(markup);
};

const run = (fn) =>
  fn().catch((e) => {
    console.error(`Build setup failed: ${e.message}`);
    process.exit(1);
  });

if (process.argv[2] === "--local") run(setLocalData);
else if (process.argv[2] === "--remote") run(setRemoteData);
else console.log("Fetch mode not specified.");