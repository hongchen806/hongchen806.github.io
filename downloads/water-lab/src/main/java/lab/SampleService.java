package lab;

import java.math.BigDecimal;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.dao.DuplicateKeyException;
import static org.springframework.http.HttpStatus.*;

@Service
public class SampleService {
    private final JdbcTemplate db;

    public SampleService(JdbcTemplate db) {
        this.db = db;
    }

    public record Row(long id, String name, long ts, BigDecimal temp, int rev) {}

    public List<Row> list(long station, int limit) {
        if (limit < 1 || limit > 100)
            throw new ResponseStatusException(BAD_REQUEST, "条数应在1到100之间");
        return db.query("""
            SELECT r.id, s.name, r.ts, r.temp, r.rev
            FROM reading r JOIN station s ON r.station_id=s.id
            WHERE r.station_id=? ORDER BY r.ts DESC, r.id DESC LIMIT ?
            """, (rs, i) -> new Row(rs.getLong("id"), rs.getString("name"),
                rs.getLong("ts"), rs.getBigDecimal("temp"), rs.getInt("rev")),
            station, limit);
    }

    private void check(BigDecimal temp) {
        if (temp == null || temp.scale() > 2 ||
                temp.abs().compareTo(new BigDecimal("999.99")) > 0)
            throw new ResponseStatusException(BAD_REQUEST, "请检查水温格式");
    }

    public void add(long station, long ts, BigDecimal temp) {
        check(temp);
        if (ts <= 0) throw new ResponseStatusException(BAD_REQUEST, "时间有误");
        if (db.queryForObject("SELECT COUNT(*) FROM station WHERE id=?",
                Integer.class, station) == 0)
            throw new ResponseStatusException(NOT_FOUND, "点位不存在");
        try {
            db.update("INSERT INTO reading(station_id,ts,temp) VALUES (?,?,?)",
                station, ts, temp);
        } catch (DuplicateKeyException ex) {
            throw new ResponseStatusException(CONFLICT, "同一时刻已经采过了");
        }
    }

    public void edit(long id, int rev, BigDecimal temp) {
        check(temp);
        int n = db.update("""
            UPDATE reading SET temp=?, rev=rev+1 WHERE id=? AND rev=?
            """, temp, id, rev);
        if (n == 0) throw new ResponseStatusException(CONFLICT, "请刷新后再修改");
    }

    public void remove(long id) {
        if (db.update("DELETE FROM reading WHERE id=?", id) == 0)
            throw new ResponseStatusException(NOT_FOUND, "记录不存在");
    }

    @Transactional
    public void addPair(long station, long ts, BigDecimal first, BigDecimal second) {
        add(station, ts, first);
        add(station, ts + 300000, second);
    }
}
