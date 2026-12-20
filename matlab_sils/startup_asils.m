function startup_asils()
%STARTUP_ASILS  Put the TRI-NETRA ADCS SILS (asils) on the path. Run once per
%   MATLAB/Octave session. The vendored Precision Orbit Propagator (pop/) is
%   not: no run calls it (the twin's precision orbit flies env's generated
%   models); it is the referent the tests put on the path themselves.
%
%     >> startup_asils
%     >> rec = asils.run('nadir_hold_ais', 'cases/ais_3u.csv');
%
%   Copyright (c) 2026 Agastya. All rights reserved. See NOTICE.md.
    here = fileparts(mfilename('fullpath'));
    if exist('OCTAVE_VERSION', 'builtin')
        warning('off', 'Octave:shadowed-function');
        warning('off', 'Octave:language-extension');
    end
    addpath(here);
    fprintf('TRI-NETRA ADCS SILS %s ready (root: %s)\n', asils.version(), here);
    programs_(here);
end

function programs_(here)
% where the twin found the engine (adcs: every run asks it for the flight software's blob) and the design library's
% command (tndb: trinetra.open), or exactly what to do when it did not (asils.util.program says where it looks)
    plat = asils.util.platform();
    ext = ''; if ispc, ext = '.exe'; end
    what = struct('adcs', 'the engine', 'tndb', 'the design library''s command');
    for n = {'adcs', 'tndb'}
        exe = asils.util.program(n{1});
        if ~isempty(exe) && exist(exe, 'file') == 2 && isunix, executable_(exe); end
        if ~isempty(exe) && exist(exe, 'file') == 2
            fprintf('  %s (%s): %s\n', n{1}, what.(n{1}), exe);
        elseif ~isempty(exe)
            fprintf('  %s (%s): NOT FOUND. $%s_BIN names %s, which is not there: correct it, or setenv(''%s_BIN'', '''') to use the zip''s own\n', ...
                n{1}, what.(n{1}), upper(n{1}), exe, upper(n{1}));
        elseif isempty(plat)
            fprintf(['  %s (%s): NOT FOUND. This computer (%s) is none of the systems the zip carries programs for ' ...
                '(windows-x86_64, linux-x86_64, macos-arm64, macos-x86_64): build it from the repository ' ...
                '(cargo build --release -p adcs-cli -p trinetra-design in engine/), then setenv(''%s_BIN'', ''<path to %s>'')\n'], ...
                n{1}, what.(n{1}), computer(), upper(n{1}), n{1});
        else
            fprintf(['  %s (%s): NOT FOUND. Looked for $%s_BIN, %s, %s and the repository''s engine/target/release. ' ...
                'Unzip the whole twin zip (its bin/%s holds it), or setenv(''%s_BIN'', ''<path to %s%s>'')\n'], ...
                n{1}, what.(n{1}), upper(n{1}), fullfile(here, 'bin', plat, [n{1} ext]), fullfile(here, 'bin', [n{1} ext]), ...
                plat, upper(n{1}), n{1}, ext);
        end
    end
end

function executable_(f)
% a zip unpacked by a tool that drops the executable bit (MATLAB's unzip): put it back, or say how
    [ok, a] = fileattrib(f);
    if ok && isfield(a, 'UserExecute') && ~isequal(a.UserExecute, 1) && ~isequal(a.UserExecute, true)
        [rc, ~] = system(['chmod u+x ' asils.util.shellq(f)]);
        if rc ~= 0
            fprintf('  %s is not executable: run chmod u+x on it\n', f);
        end
    end
end
