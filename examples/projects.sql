-- Load into an empty PostgreSQL database for the Relentity recipes on relentity.f4php.org.
BEGIN;

CREATE TABLE manager (
    "managerUUID" uuid PRIMARY KEY,
    name text NOT NULL,
    email text NOT NULL,
    "passwordHash" text NOT NULL
);

CREATE TABLE project (
    "projectUUID" uuid PRIMARY KEY,
    "managerUUID" uuid REFERENCES manager,
    "accountUUID" uuid NOT NULL,
    code text NOT NULL,
    enabled boolean NOT NULL,
    "isPublic" boolean NOT NULL
);

CREATE TABLE task (
    "taskUUID" uuid PRIMARY KEY,
    "projectUUID" uuid NOT NULL REFERENCES project,
    title text NOT NULL,
    "createdAt" timestamptz NOT NULL,
    completed boolean NOT NULL,
    "isPublic" boolean NOT NULL
);

CREATE TABLE project_member (
    "projectUUID" uuid NOT NULL REFERENCES project,
    "managerUUID" uuid NOT NULL REFERENCES manager,
    PRIMARY KEY ("projectUUID", "managerUUID")
);

CREATE TABLE employee (
    "employeeUUID" uuid PRIMARY KEY,
    name text NOT NULL
);

CREATE TABLE project_employee (
    "projectUUID" uuid NOT NULL REFERENCES project,
    "employeeUUID" uuid NOT NULL REFERENCES employee,
    PRIMARY KEY ("projectUUID", "employeeUUID")
);

CREATE TABLE task_dependency (
    "taskUUID" uuid NOT NULL REFERENCES task,
    "blockedByUUID" uuid NOT NULL REFERENCES task,
    PRIMARY KEY ("taskUUID", "blockedByUUID")
);

-- Synthetic rows for the examples. The concealed value is a fixture.
INSERT INTO manager ("managerUUID", name, email, "passwordHash") VALUES
    ('10000000-0000-4000-8000-000000000001', 'Ada', 'ada@example.test', 'fixture-value'),
    ('10000000-0000-4000-8000-000000000002', 'Grace', 'grace@example.test', 'fixture-value');

INSERT INTO project ("projectUUID", "managerUUID", "accountUUID", code, enabled, "isPublic") VALUES
    ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
     '30000000-0000-4000-8000-000000000001', 'ALPHA', true, true),
    ('20000000-0000-4000-8000-000000000002', NULL,
     '30000000-0000-4000-8000-000000000001', 'BETA', false, false),
    ('20000000-0000-4000-8000-000000000003', NULL,
     '30000000-0000-4000-8000-000000000002', 'GAMMA', true, false);

INSERT INTO task ("taskUUID", "projectUUID", title, "createdAt", completed, "isPublic") VALUES
    ('40000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001',
     'Open', '2026-01-01 09:00:00+00', false, true),
    ('40000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001',
     'Private', '2026-01-02 09:00:00+00', true, false),
    ('40000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000003',
     'Hidden project', '2026-01-01 09:00:00+00', true, true),
    ('40000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000001',
     'Review', '2026-01-03 09:00:00+00', false, true);

INSERT INTO project_member ("projectUUID", "managerUUID") VALUES
    ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001'),
    ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002'),
    ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000002');

INSERT INTO employee ("employeeUUID", name) VALUES
    ('50000000-0000-4000-8000-000000000001', 'Linus'),
    ('50000000-0000-4000-8000-000000000002', 'Margaret');

INSERT INTO project_employee ("projectUUID", "employeeUUID") VALUES
    ('20000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001'),
    ('20000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000002'),
    ('20000000-0000-4000-8000-000000000003', '50000000-0000-4000-8000-000000000002');

-- "Open" waits for "Private", which is done; "Review" waits for "Open", which is not
INSERT INTO task_dependency ("taskUUID", "blockedByUUID") VALUES
    ('40000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000002'),
    ('40000000-0000-4000-8000-000000000004', '40000000-0000-4000-8000-000000000001');

COMMIT;
