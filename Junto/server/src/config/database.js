import { Sequelize } from "sequelize";
import dotenv from "dotenv";

dotenv.config();

const sequelize = new Sequelize(
  process.env.DATABASE_URL || process.env.PG_CONNECTION_STRING,
  {
    dialect: "postgres",
    logging: process.env.NODE_ENV === "development" ? console.log : false,
    pool: {
      max: Number(process.env.PG_POOL_MAX) || 10,
      min: 0,
      acquire: 30000,
      idle: 10000,
    },
    dialectOptions: {
      ssl:
        process.env.DATABASE_SSL === "true"
          ? { rejectUnauthorized: false }
          : false,
    },
  }
);

function _makeThenable(value) {
  return {
    then(onFulfilled) {
      return Promise.resolve(value).then(onFulfilled);
    },
    catch(onRejected) {
      return Promise.resolve(value).catch(onRejected);
    },
  };
}

class TableQueryStub {
  constructor(table) {
    this.table = table;
    this._select = null;
    this._filters = [];
    this._limit = null;
    this._single = false;
    this._payload = null;
  }

  select() {
    this._select = Array.from(arguments);
    return this;
  }

  contains(column, value) {
    this._filters.push({ type: "contains", column, value });
    return this;
  }

  ilike(column, pattern) {
    this._filters.push({ type: "ilike", column, pattern });
    return this;
  }

  eq(column, value) {
    this._filters.push({ type: "eq", column, value });
    return this;
  }

  limit(n) {
    this._limit = n;
    return this;
  }

  single() {
    this._single = true;
    return this;
  }

  insert(payload) {
    this._payload = payload;
    return _makeThenable({ data: payload ? [payload] : [], error: null });
  }

  update(payload) {
    this._payload = payload;
    return _makeThenable({ data: payload ? [payload] : [], error: null });
  }

  delete() {
    return _makeThenable({ data: [], error: null });
  }

  // When awaited, always resolve to an object like { data, error }
  then(resolve) {
    // For .single(), return data: null; for select, return empty array
    const data = this._single ? null : [];
    return Promise.resolve({ data, error: null }).then(resolve);
  }
}

class AdminStub {
  rpc(name, params) {
    return Promise.resolve({ data: null, error: null });
  }

  from(table) {
    return new TableQueryStub(table);
  }
}

export function getAdminClient() {
  return new AdminStub();
}

export default sequelize;
