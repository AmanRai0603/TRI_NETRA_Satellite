function [rc, txt] = shell(cmd, env)
%ASILS.UTIL.SHELL  Run one command line with system(), the same in MATLAB and GNU Octave, on POSIX and on Windows: the
%   twin's one way to run a program (the engine, adcs; the design library, tndb).
%   [rc, txt] = asils.util.shell(cmd)
%   [rc, txt] = asils.util.shell(cmd, {'ADCS_ROOT', R; 'TRINETRA_DESIGN', f})
%
%   cmd is the line with each word quoted by asils.util.shellq. env (a cell of name, value rows) are the environment
%   variables the program reads: each is set with setenv for the call and put back as it was after it, even when the
%   call fails. An assignment written before the command (VAR=value cmd) is the POSIX shell's alone: Windows' cmd
%   refuses it ('ADCS_ROOT' is not recognized as an internal or external command).
%
%   On Windows a line that starts with a double quote (a quoted program) is started with `call `: system() runs it with
%   cmd /c, which takes the first and the last double quote off a line that starts with one and holds more than two.
%   GNU Octave wraps the line in quotes of its own first and MATLAB does not; a line that does not start with a quote
%   comes through cmd /c whole either way.
%   Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
    if nargin < 2, env = cell(0, 2); end
    old = cell(size(env, 1), 2);
    for i = 1:size(env, 1)
        old(i, :) = {env{i, 1}, getenv(env{i, 1})};
    end
    c = onCleanup(@() restore_(old)); %#ok<NASGU>
    for i = 1:size(env, 1)
        setenv(env{i, 1}, env{i, 2});
    end
    if ispc && strncmp(cmd, '"', 1), cmd = ['call ' cmd]; end
    [rc, txt] = system(cmd);
end

function restore_(old)
% each variable back to its value before the call; one that was empty or unset is unset (the engine reads an empty
% ADCS_ROOT or TRINETRA_DESIGN as unset)
    for i = 1:size(old, 1)
        if ~isempty(old{i, 2})
            setenv(old{i, 1}, old{i, 2});
        elseif exist('unsetenv') %#ok<EXIST>
            unsetenv(old{i, 1});
        else
            setenv(old{i, 1}, '');
        end
    end
end
