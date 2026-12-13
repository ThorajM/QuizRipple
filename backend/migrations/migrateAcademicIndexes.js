const { SchoolClass } = require('../models/Academic');

async function migrateAcademicIndexes() {
  await SchoolClass.init();
  await SchoolClass.collection.createIndex({ schoolId: 1, academicYearId: 1, name: 1 }, { unique: true });
  const indexes = await SchoolClass.collection.indexes();
  const legacy = indexes.find(index => index.name === 'schoolId_1_name_1' && index.unique === true &&
    JSON.stringify(index.key) === JSON.stringify({ schoolId: 1, name: 1 }));
  if (legacy) {
    // Install the replacement constraint before relaxing the old cross-year one.
    await SchoolClass.collection.dropIndex(legacy.name);
    console.log('Migrated class uniqueness to school, academic year and name; no class records changed.');
  }
}

module.exports = migrateAcademicIndexes;
