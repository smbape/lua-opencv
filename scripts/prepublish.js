const { spawnExec } = require("../generator/child_process-extra");
const sysPath = require("node:path");
const fs = require("fs-extra");
const os = require("node:os");
const eachOfLimit = require("async/eachOfLimit");
const waterfall = require("async/waterfall");
const prepublishRoot = sysPath.resolve(__dirname, "..", "out", "prepublish");
const wrapperSuffix = os.platform() === "win32" ? ".bat" : "";
const shellSuffix = os.platform() === "win32" ? ".bat" : ".sh";
const pkgName = require("../package.json").name;

const addCMakeVariables = async (scmRockSpec, variables, modifier) => {
    const buffer = await fs.readFile(scmRockSpec);

    let rockspec = buffer.toString();

    if (variables.length !== 0) {
        const iend = rockspec.indexOf("LUA_INCDIR");
        const istart = rockspec.lastIndexOf("\n", iend) + 1;
        const indent = " ".repeat(iend - istart);
        rockspec = rockspec.replace("LUA_INCDIR = \"$(LUA_INCDIR)\",", `LUA_INCDIR = "$(LUA_INCDIR)",\n${ indent }${ variables.join(`,\n${ indent }`) },`);
    }

    if (typeof modifier === "function") {
        rockspec = modifier(rockspec);
    }

    return fs.writeFile(scmRockSpec, rockspec);
};

const prepublish = (target, version, options, next) => {
    const { name } = options;
    const workspaceRoot = sysPath.join(prepublishRoot, "build");
    const projectRoot = sysPath.join(workspaceRoot, name);

    waterfall([
        next => {
            fs.mkdirs(projectRoot, next);
        },

        (performed, next) => {
            fs.access(sysPath.join(projectRoot, ".git"), fs.constants.X_OK, err => {
                next(null, !err);
            });
        },

        (exists, next) => {
            const { branch } = options;
            const tasks = [];
            const origin = sysPath.resolve(__dirname, "..");

            if (exists) {
                tasks.push(...[
                    ["git", ["remote", "set-url", "origin", origin]],
                    ["git", ["reset", "--hard", "HEAD"]],
                    ["git", ["clean", "-fd"]],
                    ["git", ["fetch", "origin", branch]],
                    ["git", ["checkout", branch]],
                    ["git", ["pull", "origin", branch, "--force"]],
                    ["git", ["branch", `--set-upstream-to=origin/${ branch }`, branch]],
                ]);
            } else {
                tasks.push(...[
                    ["git", ["init", "-b", branch]],
                    ["git", ["remote", "add", "origin", origin]],
                    ["git", ["pull", "origin", branch]],
                    ["git", ["config", "pull.rebase", "true"]],
                    ["git", ["config", "user.email", "you@example.com"]],
                    ["git", ["config", "user.name", "Your Name"]],
                    ["git", ["branch", `--set-upstream-to=origin/${ branch }`, branch]],
                ]);
            }

            eachOfLimit(tasks, 1, (job, icmd, next) => {
                if (typeof job === "function") {
                    job(next);
                    return;
                }

                const [cmd, args] = job;

                spawnExec(cmd, args, {
                    stdio: "inherit",
                    cwd: projectRoot,
                }, next);
            }, next);
        },

        async () => {
            const { cmake_build_args, cmake_rock_args } = options;

            let pkgRockSpec = sysPath.join(projectRoot, "luarocks", `${ pkgName }-scm-1.rockspec`);

            if (Array.isArray(cmake_rock_args) && cmake_rock_args.length !== 0) {
                const newRockSpec = sysPath.join(projectRoot, "luarocks", "lua_modules", `${ pkgName }-scm-1.rockspec`);
                await fs.copy(pkgRockSpec, newRockSpec);
                await addCMakeVariables(newRockSpec, cmake_rock_args);
                pkgRockSpec = newRockSpec;
            }

            const keepRockSpec = name === pkgName && cmake_build_args.length === 0;
            const scmRockSpec = keepRockSpec ? pkgRockSpec : sysPath.join(projectRoot, `${ name }-scm-1.rockspec`);

            if (!keepRockSpec) {
                if (scmRockSpec !== pkgRockSpec) {
                    await fs.copy(pkgRockSpec, scmRockSpec);
                }
                await addCMakeVariables(scmRockSpec, cmake_build_args, rockspec => rockspec.replaceAll(pkgName, name));
            }

            return [pkgRockSpec, scmRockSpec];
        },

        ([pkgRockSpec, scmRockSpec], next) => {
            const luarocks = sysPath.join("luarocks", `luarocks${ wrapperSuffix }`);

            const tasks = [];

            if (version) {
                tasks.push(...[
                    [sysPath.join(projectRoot, `build${ shellSuffix }`), [`-DLua_VERSION=${ version }`, "--target", target, "--install"]],
                    [sysPath.join(projectRoot, `build${ shellSuffix }`), [`-DLua_VERSION=${ version }`, "--target", "luarocks"]],
                    [luarocks, ["config", "--scope", "project", "cmake_generator", "Ninja"]],
                ]);
            }

            if (options.pack) {
                const args = ["--trace-uncaught", sysPath.join("scripts", "pack.js"), "--rockspec", scmRockSpec];

                if (version) {
                    args.push("--lua-version", version);
                } else {
                    args.push("--source");
                }

                for (const key of ["server"]) {
                    const prop = key.replaceAll("-", "_");
                    if (options[prop]) {
                        args.push(`--${ key }`, options[prop]);
                    }
                }

                if (options.pack_source_rockspec) {
                    args.push("--package-rockspec", pkgRockSpec);
                }

                tasks.push(["node", args]);
            } else if (version) {
                tasks.push([luarocks, ["make", scmRockSpec]]);
            }

            eachOfLimit(tasks, 1, (job, icmd, next) => {
                if (typeof job === "function") {
                    job(next);
                    return;
                }

                const [cmd, args] = job;

                spawnExec(cmd, args, {
                    stdio: "inherit",
                    cwd: projectRoot,
                }, next);
            }, next);
        },
    ], next);
};

const setDefaults = options => {
    if (!options.name) {
        options.name = pkgName;
    }

    if (!options.server) {
        options.server = process.env.LUAROCKS_SERVER ? sysPath.resolve(process.env.LUAROCKS_SERVER) : sysPath.join(prepublishRoot, "server");
    }

    if (!options.branch) {
        options.branch = process.env.GIT_BRANCH || "main";
    }

    if (!options.source && !options.binary) {
        options.source = true;
        options.binary = true;
    }

    for (const prop of ["server"]) {
        if (typeof options[prop] === "string") {
            options[prop] = sysPath.resolve(options[prop]);
        }
    }
};

const options = {
    cmake_build_args: [],
    contrib: true,
};

const getKeyProp = key => {
    return key.replaceAll("-", "_");
};

const aliases = new Map([]);

const optionValueKeys = new Set([
    "--pack",
    "--pack-source-rockspec",
    "--source",
    "--binary",
    "--contrib",
]);

const oneValueKeys = new Set([
    "--branch",
    "--server",
    "--name",
    "--lua-versions",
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

    if (key === "-D") {
        if (++i === argv.length) {
            throw new Error("Missing definition key");
        }

        if (!argv[i].includes("=")) {
            throw new Error(`Missing value for option ${ argv[i] }`);
        }

        argv[i] = key + argv[i];
        continue;
    }

    if (key.startsWith("-D")) {
        if (eq === -1) {
            if (++i === argv.length) {
                throw new Error(`Unknown option ${ arg }`);
            }
            value = argv[i];
        }
        const colon = key.indexOf(":");
        const arg_name = key.slice("-D".length, colon === -1 ? key.length : colon);
        options.cmake_build_args.push(`${ arg_name } = ${ JSON.stringify(value) }`);
        continue;
    }

    throw new Error(`Unknown option ${ arg }`);
}

setDefaults(options);

const versions = options.lua_versions ? options.lua_versions.trim().split(/[\s,]+/) : [];
const flavors = new Set([""]);

if (options.contrib) {
    flavors.add("contrib");
}

const flavorConfigs = {
    contrib: opts => {
        opts.name += "-contrib";
        opts.cmake_rock_args = ["BUILD_contrib = \"ON\""];
    },
};

const setFlavor = (flavor, opts) => {
    if (Object.hasOwn(flavorConfigs, flavor)) {
        flavorConfigs[flavor](opts);
    }
};

eachOfLimit([
    ["luajit", "luajit-2.1"],
    ["lua", "5.5"],
    ["lua", "5.4"],
    ["lua", "5.3"],
    ["lua", "5.2"],
    ["lua", "5.1"],
    ["src"],
], 1, ([target, version], i, next) => {
    if (version ? !options.binary || versions.length !== 0 && !versions.includes(version) : !options.source) {
        next();
        return;
    }

    eachOfLimit(flavors, 1, (flavor, j, next) => {
        // Poor man deep copy
        const opts = JSON.parse(JSON.stringify(options));
        setFlavor(flavor, opts);
        prepublish(target, version, opts, next);
    }, next);
});
