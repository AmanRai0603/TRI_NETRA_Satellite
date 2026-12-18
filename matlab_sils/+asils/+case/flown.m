function [x, unconfirmed] = flown(c, key)
%ASILS.CASE.FLOWN  The value a run flies or is judged against: the case's stated value, else the developer's proposal marked unconfirmed.
%   [x, unconfirmed] = asils.case.flown(c, 'mission.w0')
%   NaN when the line is neither stated nor proposed (the engine's Case::flown, adcs-sim/src/case.rs; DR-design-004, owner question 24).
%   Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
    f = strrep(key, '.', '_');
    x = NaN; unconfirmed = false;
    if isfield(c.v, f) && isfinite(c.v.(f))
        x = c.v.(f);
    elseif isfield(c, 'proposals') && isfield(c.proposals, f) && isfinite(c.proposals.(f).value)
        x = c.proposals.(f).value; unconfirmed = true;
    end
end
