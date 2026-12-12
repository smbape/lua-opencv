const { spawnExec } = require("../generator/child_process-extra");
const sysPath = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
const eachOfLimit = require("async/eachOfLimit");
const waterfall = require("async/waterfall");
const doctoc = require("../generator/doctoc");
const { version, versions } = require("./versions");

const workspaceRoot = sysPath.resolve(__dirname, "..");

const updateContent = (file, replacer, cb) => {
    waterfall([
        next => {
            fs.readFile(file, next);
        },

        (buffer, next) => {
            const oldContent = buffer.toString();
            const newContent = replacer(oldContent);

            if (newContent === oldContent) {
                next(null, false);
                return;
            }

            fs.writeFile(file, newContent, err => {
                next(err, true);
            });
        },
    ], cb);
};

const files_to_change = [
    "README.md",
    "docs/hosting-you-own-binary-rocks-Windows.md",
    "docs/hosting-you-own-binary-rocks-Linux.md",
    "luarocks/opencv_lua-scm-1.rockspec",
    "scripts/tasks.sh",
].map(filename => sysPath.join(workspaceRoot, filename));

const changed_files = new Set();

const VERSION_REG = "[0-9]+\\.[0-9]+\\.[0-9]+(?:-[0-9]+)?";

waterfall([
    next => {
        eachOfLimit(files_to_change, os.cpus().length, (filename, i, next) => {
            updateContent(filename, oldContent => {
                return oldContent
                    .replace(new RegExp(`(/lua-opencv/releases/download/v|/lua-opencv/tree/v)${ VERSION_REG }`, "g"), `$1${ version }`)
                    .replace(new RegExp(`(--branch v)${ VERSION_REG }( https://github.com/smbape/lua-opencv)`, "g"), `$1${ version }$2`)
                    .replace(new RegExp("\\$\\{DIST_VERSION:-\\d+\\}", "g"), `\${DIST_VERSION:-${ versions[3] }}`);
            }, (err, hasChanged) => {
                if (hasChanged) {
                    changed_files.add(filename);
                }
                next(err);
            });
        }, next);
    },

    next => {
        const readme = sysPath.join(workspaceRoot, "README.md");

        doctoc.transformAndSave([readme], (err, transformed) => {
            if (transformed) {
                changed_files.add(readme);
            }
            next(err);
        });
    },

    next => {
        if (changed_files.size === 0) {
            next();
            return;
        }

        spawnExec("git", ["add", ...Array.from(changed_files).map(filename => sysPath.relative(workspaceRoot, filename))], {
            stdio: "inherit",
            cwd: workspaceRoot,
        }, (code_or_error, stdout, stderr) => {
            next(code_or_error);
        });
    },
], err => {
    if (err) {
        throw err;
    }
});
