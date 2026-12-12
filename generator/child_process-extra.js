const child_process = require("node:child_process");
const os = require("node:os");
const sysPath = require("node:path");

Object.assign(exports, child_process);

const { spawn, spawnSync } = child_process;

exports.unixEscape = (arg, verbatim = true) => {
    if (verbatim && os.platform() === "win32" && arg[0] === "/" && arg[1] !== "/") {
        arg = `/${ arg }`;
    }

    if (/[^\w/=.-]/.test(arg)) {
        arg = `'${ arg.replaceAll("'", "'\\''") }'`;
    }

    return arg;
};

exports.unixCmd = argv => {
    return argv.map(arg => exports.unixEscape(arg)).join(" ");
};

exports.unixPath = path => {
    return path.replaceAll("\\", "/").replace(/^(\w+):/, (match, drive) => {
        return `/${ drive.toLowerCase() }`;
    });
};

exports.unixEnv = (key, value) => {
    if (os.platform() === "win32" && key === "PATH") {
        value = value.split(sysPath.delimiter).map(exports.unixPath).join(":");
    }
    return `${ key }=${ exports.unixEscape(value, false) }`;
};

exports.spawnExec = (cmd, args, options, next) => {
    // https://nodejs.org/docs/latest-v18.x/api/child_process.html#spawning-bat-and-cmd-files-on-windows
    if (os.platform() === "win32" && (cmd.endsWith(".bat") || cmd.endsWith(".cmd"))) {
        args.splice(0, 0, "/c", cmd);
        cmd = "cmd.exe";
    }

    options = Object.assign({}, options);

    const {stdio} = options;

    if (stdio === "tee") {
        options.stdio = ["inherit", "pipe", "pipe"];
    }

    const stdout = Object.assign([], {
        nread: 0
    });

    const stderr = Object.assign([], {
        nread: 0
    });

    if (options.log !== false) {
        console.log(exports.unixCmd([cmd, ...args]));
    }

    let err = false;

    const child = spawn(cmd, args, options);

    child.on("error", _err => {
        err = true;
        next(_err);
    });

    child.on("close", code => {
        if (err) {
            return;
        }

        if (stdio === "tee" || stdio === "pipe" || Array.isArray(stdio) && (stdio[1] === "pipe" || stdio[2] === "pipe")) {
            next(code, Buffer.concat(stdout, stdout.nread), Buffer.concat(stderr, stderr.nread));
        } else {
            next(code);
        }
    });

    if (stdio === "tee" || stdio === "pipe" || Array.isArray(stdio) && stdio[1] === "pipe") {
        child.stdout.on("data", chunk => {
            stdout.push(chunk);
            stdout.nread += chunk.length;

            if (stdio === "tee") {
                process.stdout.write(chunk);
            }
        });
    }

    if (stdio === "tee" || stdio === "pipe" || Array.isArray(stdio) && stdio[2] === "pipe") {
        child.stderr.on("data", chunk => {
            stderr.push(chunk);
            stderr.nread += chunk.length;

            if (stdio === "tee") {
                process.stderr.write(chunk);
            }
        });
    }

    return child;
};

exports.spawnShellSync = (cmd, args, options = {}) => {
    // https://nodejs.org/docs/latest-v18.x/api/child_process.html#spawning-bat-and-cmd-files-on-windows
    if (os.platform() === "win32" && (cmd.endsWith(".bat") || cmd.endsWith(".cmd"))) {
        args.splice(0, 0, "/c", cmd);
        cmd = "cmd.exe";
    }

    return spawnSync(cmd, args, options);
};
