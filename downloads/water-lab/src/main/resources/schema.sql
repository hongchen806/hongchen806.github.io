CREATE TABLE station (
    id BIGINT PRIMARY KEY,
    name VARCHAR(80) NOT NULL UNIQUE
);

CREATE TABLE reading (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    station_id BIGINT NOT NULL,
    ts BIGINT NOT NULL,
    temp DECIMAL(5,2) NOT NULL,
    rev INT NOT NULL DEFAULT 0,
    FOREIGN KEY (station_id) REFERENCES station(id),
    UNIQUE (station_id, ts)
);
