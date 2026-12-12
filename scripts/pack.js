const { spawnExec } = require("../generator/child_process-extra");
const sysPath = require("node:path");
const fs = require("fs-extra");
const os = require("node:os");
const crypto = require("node:crypto");
const eachOfLimit = require("async/eachOfLimit");
const waterfall = require("async/waterfall");
const pkgName = require("../package.json").name;

const {
    version: pkgVersion,
    versions: [, , , pkgRevision],
} = require("./versions");

const OpenCV_NAME_VERSION = "opencv-5.0.0";
const baseVersion = OpenCV_NAME_VERSION.slice("opencv-".length);
const workspaceRoot = sysPath.resolve(__dirname, "..");

const batchSuffix = os.platform() === "win32" ? ".bat" : "";
const luarocksDir = sysPath.join(workspaceRoot, "luarocks");
const luarocks = sysPath.join(luarocksDir, `luarocks${ batchSuffix }`);
const lua = sysPath.join(luarocksDir, `lua${ batchSuffix }`);
const new_version = sysPath.join(__dirname, "new_version.lua");
const lua_modules = sysPath.join(luarocksDir, "lua_modules");

// https://github.com/sindresorhus/escape-string-regexp/blob/v5.0.0/index.js
const escapeRegexp = string => {
    if (typeof string !== "string") {
        throw new TypeError("Expected a string");
    }

    // Escape characters with special meaning either inside or outside character sets.
    // Use a simple backslash escape when it’s always valid, and a `\xnn` escape when the simpler form would be disallowed by Unicode patterns’ stricter grammar.
    return string
        .replace(/[|\\{}()[\]^$+*?.]/g, "\\$&")
        .replace(/-/g, "\\x2d");
};

const getLuaVersionInfo = options => {
    const lua_version = options.lua_version;
    const is_luajit = lua_version.startsWith("luajit-");
    const target = is_luajit ? lua_version : `lua${ lua_version }`;
    const abi = is_luajit ? "5.1" : lua_version;
    return {target, abi};
};

const rockspecGetInfo = rockspec => {
    return new Promise((resolve, reject) => {
        const child = spawnExec(lua, ["-"], {
            stdio: "pipe",
            cwd: __dirname,
        }, (err, stdout, stderr) => {
            if (err) {
                reject(err);
            } else {
                resolve(JSON.parse(stdout.toString().trim()));
            }
        });

        child.stdin.write(`
            local json = require("json")
            local persist = require("luarocks.core.persist")
            local tbl = {}
            persist.load_into_table(${ JSON.stringify(rockspec) }, tbl)
            print(json.encode(tbl))
        `.trim().replace(/^ {12}/mg, ""));

        child.stdin.end();
    });
};

const rockspecReplacePackageName = async (serverRockSpec, options) => {
    const pkgRockspec = options.package_rockspec;
    if (typeof pkgRockspec !== "string") {
        return serverRockSpec;
    }

    const serverRockSpecInfo = await rockspecGetInfo(serverRockSpec);
    const requestedRockspecInfo = await rockspecGetInfo(options.rockspec);

    const oldName = serverRockSpecInfo.package;
    const newName = requestedRockspecInfo.package;

    if (oldName === newName) {
        return serverRockSpec;
    }

    const buffer = await fs.readFile(serverRockSpec);

    await fs.writeFile(serverRockSpec, buffer.toString().replaceAll(oldName, newName));

    const dirname = sysPath.dirname(serverRockSpec);
    const filename = sysPath.basename(serverRockSpec).replace(oldName, newName);
    const newRockspec = sysPath.join(dirname, filename);

    await fs.move(serverRockSpec, newRockspec, {
        overwrite: true
    });

    return newRockspec;
};

const asyncify = (promise, next) => {
    promise.then(value => next(null, value), next);
};

const getTasksSrcRock = options => {
    const { server } = options;
    const rockspec = options.package_rockspec || options.rockspec;

    return [
        next => {
            spawnExec(luarocks, ["new_version", "--tag", `v${ pkgVersion }`, rockspec, pkgVersion], {
                stdio: "tee",
                cwd: server
            }, next);
        },

        async (_stdout, _stderr) => {
            let srcRockSpec = sysPath.join(server, _stdout.toString().trim().slice("Wrote ".length));
            srcRockSpec = await rockspecReplacePackageName(srcRockSpec, options);

            const scmRockSpec = sysPath.join(server, sysPath.basename(rockspec));
            if (scmRockSpec !== rockspec) {
                await fs.remove(scmRockSpec);
            }

            return srcRockSpec;
        },

        (srcRockSpec, next) => {
            spawnExec(luarocks, ["pack", srcRockSpec], {
                stdio: "inherit",
                cwd: server
            }, next);
        },
    ];
};

const updateBinaryRockManifestTaks = (serverRockSpec, options) => {
    if (!options.package_rockspec) {
        return [
            next => {
                asyncify(rockspecGetInfo(serverRockSpec), next);
            },
        ];
    }

    const pkgRockspec = options.package_rockspec;
    let rockspec, rockDir;

    return [
        next => {
            asyncify(rockspecGetInfo(serverRockSpec), next);
        },

        (info, next) => {
            rockspec = info;

            spawnExec(luarocks, ["show", "--rock-dir", rockspec.package, rockspec.version], {
                stdio: "pipe",
                cwd: workspaceRoot
            }, next);
        },

        (stdout, stderr, next) => {
            rockDir = stdout.toString().trim();
            const { abi } = getLuaVersionInfo(options);

            spawnExec(lua, [new_version, "--tag", `v${ pkgVersion }`, `--lua-dependency=== ${ abi }`, pkgRockspec, rockspec.version], {
                stdio: "tee",
                cwd: rockDir
                }, next);
        },

        (stdout, stderr, next) => {
            const binaryRockSpec = sysPath.join(rockDir, stdout.toString().trim().slice("Wrote ".length));
            const scmRockSpec = sysPath.join(rockDir, sysPath.basename(pkgRockspec));

            if (scmRockSpec !== rockspec) {
                fs.remove(scmRockSpec, err => {
                    next(err, binaryRockSpec);
                });
            } else {
                next(null, binaryRockSpec);
            }
        },

        async binaryRockSpec => {
            binaryRockSpec = await rockspecReplacePackageName(binaryRockSpec, options);
            await fs.remove(serverRockSpec);
            const server = sysPath.dirname(serverRockSpec);
            await fs.copy(binaryRockSpec, sysPath.join(server, sysPath.basename(binaryRockSpec)));
            return binaryRockSpec;
        },

        (binaryRockSpec, next) => {
            const reader = fs.createReadStream(binaryRockSpec);
            const hash = crypto.createHash("md5");
            hash.setEncoding("hex");
            reader.on("end", () => {
                hash.end();
                next(null, binaryRockSpec, hash.read());
            });
            hash.on("error", next);
            reader.pipe(hash);
        },

        async (binaryRockSpec, binaryRockSpecMD5) => {
            binaryRockSpec = sysPath.basename(binaryRockSpec);
            const rockManifest = sysPath.join(rockDir, "rock_manifest");
            const buffer = await fs.readFile(rockManifest);
            const content = buffer.toString();
            await fs.writeFile(rockManifest, content.replace(
                new RegExp(`${ escapeRegexp(`[${ JSON.stringify(binaryRockSpec) }]`) } = "\\w+"`),
                `[${ JSON.stringify(binaryRockSpec) }] = "${ binaryRockSpecMD5 }"`
            ));
            return rockspec;
        },
    ];
};

const uninstallDependency = (dependency, i, next) => {
    waterfall([
        next => {
            spawnExec(luarocks, ["list", "--porcelain", dependency], {
                stdio: "pipe",
                cwd: workspaceRoot
            }, next);
        },

        (stdout, stderr, next) => {
            if (!stdout.toString().trim().includes(dependency)) {
                next();
                return;
            }

            spawnExec(luarocks, ["remove", dependency, "--force"], {
                stdio: "inherit",
                cwd: workspaceRoot
            }, next);
        },
    ], next);
};

const uninstallRock = (rockspec, next) => {
    waterfall([
        next => {
            asyncify(rockspecGetInfo(rockspec), next);
        },

        (info, next) => {
            const dependencies = [
                info.package,
                ...info.dependencies.map(dependency => dependency.replace(/^([^\s<>=~,]+).*$/, "$1")).filter(dependency => dependency !== "lua")
            ];
            eachOfLimit(dependencies, 1, uninstallDependency, next);
        },
    ], next);
};

const getTasksBinaryRock = options => {
    return [
        next => {
            spawnExec(luarocks, ["list", "--porcelain", "luarocks"], {
                stdio: "pipe",
                cwd: workspaceRoot
            }, next);
        },

        (stdout, stderr, next) => {
            if (stdout.toString().trim().includes("luarocks")) {
                next();
                return;
            }

            spawnExec(luarocks, ["install", "luarocks"], {
                stdio: "inherit",
                cwd: workspaceRoot
            }, next);
        },

        next => {
            const { target, abi } = getLuaVersionInfo(options);
            const binaryVersion = `${ baseVersion }${ target }-${ pkgRevision }`;
            let binaryRockSpec;

            const { rockspec, server } = options;

            waterfall([
                next => {
                    spawnExec(lua, [new_version, "--tag", `v${ pkgVersion }`, `--lua-dependency=== ${ abi }`, rockspec, binaryVersion], {
                        stdio: "tee",
                        cwd: server
                    }, next);
                },

                (_stdout, _stderr, next) => {
                    binaryRockSpec = sysPath.join(server, _stdout.toString().trim().slice("Wrote ".length));
                    const scmRockSpec = sysPath.join(server, sysPath.basename(rockspec));

                    if (scmRockSpec !== rockspec) {
                        fs.remove(scmRockSpec, next);
                    } else {
                        next();
                    }
                },

                next => {
                    uninstallRock(binaryRockSpec, next);
                },

                next => {
                    spawnExec(luarocks, ["make", binaryRockSpec], {
                        stdio: "inherit",
                        cwd: workspaceRoot
                    }, next);
                },

                next => {
                    waterfall(updateBinaryRockManifestTaks(binaryRockSpec, options), next);
                },

                (info, next) => {
                    spawnExec(luarocks, ["pack", info.package, info.version], {
                        stdio: "inherit",
                        cwd: server
                    }, next);
                },
            ], next);
        },

        next => {
            const luarocks_admin = sysPath.join(lua_modules, "bin", `luarocks-admin${ batchSuffix }`);
            fs.readFile(luarocks_admin, next);
        },

        (buffer, next) => {
            const content = buffer.toString();
            const { abi } = getLuaVersionInfo(options);

            let lua_admin;

            if (os.platform() === "win32") {
                const end = content.indexOf("\" %*");
                const start = content.lastIndexOf("\"", end - 1) + 1;
                lua_admin = content.slice(start, end).replace(/rocks-\d\.\d/, `rocks-${ abi }`);
            } else {
                const end = content.indexOf("' \"$@\"");
                const start = content.lastIndexOf("'", end - 1) + 1;
                lua_admin = content.slice(start, end).replace(/rocks-\d\.\d/, `rocks-${ abi }`);
            }

            const init_argv = [
                "-e",
                [
                    `package.path='${ [
                        `${ sysPath.join(luarocksDir, "src") }/?.lua`,
                    ].join(";").replace(/[\\]/g, "/") };'..package.path`,
                ].join(";"),
            ];

            spawnExec(lua, [...init_argv, lua_admin, "make-manifest", options.server], {
                stdio: "inherit",
                cwd: luarocksDir,
            }, next);
        },
    ];
};

const setDefaults = options => {
    if (!options.server) {
        options.server = process.env.LUAROCKS_SERVER ? sysPath.resolve(process.env.LUAROCKS_SERVER) : sysPath.join(workspaceRoot, "out", "install", "luarocks");
    }

    if (!options.rockspec) {
        options.rockspec = process.env.ROCKSPEC ? sysPath.resolve(process.env.ROCKSPEC) : sysPath.join(luarocksDir, `${ pkgName }-scm-1.rockspec`);
    }

    for (const prop of ["server", "rockspec", "package_rockspec"]) {
        if (typeof options[prop] === "string") {
            options[prop] = sysPath.resolve(options[prop]);
        }
    }
};

const options = {
    cmake_build_args: [],
};

const getKeyProp = key => {
    return key.replaceAll("-", "_");
};

const aliases = new Map([]);

const optionValueKeys = new Set([
    "--source",
]);

const oneValueKeys = new Set([
    "--lua-version",
    "--server",
    "--rockspec",
    "--package-rockspec",
]);

const argv = process.argv.slice(2);

for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const eq = arg.indexOf("=");

    let key, value;

    if (eq === -1) {
        key = arg;
        value = true;
    } else {
        key = arg.slice(0, eq);
        value = arg.slice(eq + 1);
    }

    if (aliases.has(key)) {
        key = aliases.get(key);
    }

    if (optionValueKeys.has(key)) {
        if (value !== true) {
            throw new Error(`${ key } is a flag not, therefore, cannot have a value`);
        }
        options[getKeyProp(key.slice("--".length))] = value;
        continue;
    }

    if (key.startsWith("--no-") && optionValueKeys.has(`--${ key.slice("--no-".length) }`)) {
        if (value !== true) {
            throw new Error(`${ key } is a flag not, therefore, cannot have a value`);
        }
        options[getKeyProp(key.slice("--no-".length))] = !value;
        continue;
    }

    if (oneValueKeys.has(key)) {
        if (eq === -1) {
            if (++i === argv.length) {
                throw new Error(`Missing value for option ${ key }`);
            }
            value = argv[i];
        }
        options[getKeyProp(key.slice("--".length))] = value;
        continue;
    }

    throw new Error(`Unknown option ${ arg }`);
}

setDefaults(options);

waterfall([
    next => {
        fs.mkdirs(lua_modules, next);
    },

    (performed, next) => {
        fs.symlink("../../docs", sysPath.join(lua_modules, "docs"), "junction", err => {
            next(err && err.code === "EEXIST" ? null : err);
        });
    },

    next => {
        fs.symlink("../../samples", sysPath.join(lua_modules, "samples"), "junction", err => {
            next(err && err.code === "EEXIST" ? null : err);
        });
    },

    next => {
        fs.mkdirs(options.server, next);
    },

    (performed, next) => {
        const tasks = [];

        if (options.source) {
            tasks.push(...getTasksSrcRock(options));
        }

        if (options.lua_version) {
            tasks.push(...getTasksBinaryRock(options));
        }

        waterfall(tasks, next);
    },
], err => {
    if (err) {
        throw err;
    }
});
