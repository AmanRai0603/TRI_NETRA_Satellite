function res = run_campaign_workers(id, n, varargin)
%RUN_CAMPAIGN_WORKERS  Run a Monte Carlo campaign on N worker processes, then collect: run_campaign.sh's route with
%   nothing but MATLAB or GNU Octave, on Windows as on Linux and macOS (no bash, no python).
%   >> addpath tools; run_campaign_workers('mc_nadir_ais', 4)
%   >> run_campaign_workers('mc_nadir_ais', 2, 'runs', 1:4)     % only these runs, shared between the workers
%
%   Each worker is the program running this one (matlab -batch, or octave-cli), started in the background with its
%   share of the runs (w:n:end, as run_campaign.sh gives them), logging to store/results/<id>_worker<w>.log. When every
%   worker has said it is done, this process runs run_campaign(id, runs): a run a worker did not finish is flown here
%   (each run's file is written once, asils.campaign.run), then the campaign is collected (and, for every run, plotted
%   and written). MATLAB with the Parallel Computing Toolbox can use run_campaign(id) alone (parfor).
%   Copyright (c) 2026 Agastya. All rights reserved.
    o = struct('runs', []);
    for k = 1:2:numel(varargin)
        assert(isfield(o, varargin{k}), 'run_campaign_workers:option', 'run_campaign_workers has no option %s', varargin{k});
        o.(varargin{k}) = varargin{k+1};
    end
    R = asils.util.root();
    C = asils.util.readjson(fullfile(R, 'data', 'campaigns', [id '.json']));
    runs = o.runs;
    if isempty(runs), runs = 1:C.runs; end
    assert(isnumeric(n) && isscalar(n) && n >= 1 && n == round(n), 'run_campaign_workers:n', 'the number of workers is a whole number from 1: %s', mat2str(n));
    logs = fullfile(R, 'store', 'results');
    if ~exist(logs, 'dir'), mkdir(logs); end
    done = cell(1, n);
    for w = 1:n
        share = runs(w:n:end);
        done{w} = fullfile(logs, sprintf('%s_worker%d.done', id, w));
        if exist(done{w}, 'file') == 2, delete(done{w}); end
        if isempty(share), write_done_(done{w}, 0); continue, end
        code = sprintf(['cd(%s); startup_asils; addpath tools; rc = 0; try, run_campaign(%s, %s); catch e, disp(e.message); rc = 1; end; ' ...
            'f = fopen(%s, ''w''); fprintf(f, ''%%d'', rc); fclose(f); exit(rc);'], ...
            mq_(R), mq_(id), mat2str(share), mq_(done{w}));
        log = fullfile(logs, sprintf('%s_worker%d.log', id, w));
        [rc, txt] = asils.util.shell(background_(program_(code), log));
        assert(rc == 0, 'run_campaign_workers:start', 'worker %d did not start: %s', w, strtrim(txt));
        fprintf('[campaign %s] worker %d of %d: %d runs (log %s)\n', id, w, n, numel(share), log);
    end
    left = 1:n; failed = [];
    while ~isempty(left)
        pause(2);
        for w = left
            if exist(done{w}, 'file') == 2
                rc = str2double(fileread(done{w}));
                left(left == w) = [];
                if rc ~= 0, failed(end+1) = w; end %#ok<AGROW>
                fprintf('[campaign %s] worker %d %s\n', id, w, ifelse_(rc == 0, 'done', 'stopped with an error (its log says why)'));
            end
        end
    end
    if ~isempty(failed)
        fprintf('[campaign %s] workers %s stopped: their runs left are flown here\n', id, mat2str(failed));
    end
    for w = 1:n, delete(done{w}); end
    if isequal(runs, 1:C.runs), res = run_campaign(id); else, res = run_campaign(id, runs); end
end

function cmd = program_(code)
% this program (MATLAB or GNU Octave), running code with no window, quoted for system()'s shell
    q = @asils.util.shellq;
    if exist('OCTAVE_VERSION', 'builtin')
        exe = fullfile(OCTAVE_HOME, 'bin', 'octave-cli');
        if ispc, exe = [exe '.exe']; end
        cmd = sprintf('%s --no-gui -q --eval %s', q(exe), q(code));
    else
        cmd = sprintf('%s -batch %s', q(fullfile(matlabroot, 'bin', 'matlab')), q(code));
    end
end

function line = background_(cmd, log)
% cmd started in the background, its output to log: start /b in Windows' cmd, & in a POSIX shell
    q = @asils.util.shellq;
    if ispc
        line = sprintf('start "" /b %s > %s 2>&1', cmd, q(log));
    else
        line = sprintf('%s < /dev/null > %s 2>&1 &', cmd, q(log));
    end
end

function s = mq_(t)
% a text as a MATLAB string literal
    s = ['''' strrep(t, '''', '''''') ''''];
end

function write_done_(f, rc)
    fid = fopen(f, 'w'); fprintf(fid, '%d', rc); fclose(fid);
end

function y = ifelse_(c, a, b)
    if c, y = a; else, y = b; end
end
